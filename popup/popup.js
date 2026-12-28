document.addEventListener('DOMContentLoaded', () => {
    // Views
    const homeView = document.getElementById('home-view');
    const editorView = document.getElementById('editor-view');
    
    // Header
    const themeBtn = document.getElementById('theme-btn');
    
    // Home Elements
    const modeRadios = document.querySelectorAll('input[name="mode"]');
    const convertBtn = document.getElementById('convert-btn');
    const convertBtnText = document.getElementById('convert-btn-text');
    const convertDesc = document.getElementById('convert-description');
    const selectSectionBtn = document.getElementById('select-section-btn');
    const openEditorBtn = document.getElementById('open-editor-btn');
    
    // Editor Elements
    const backBtn = document.getElementById('back-btn');
    const keepLinksToggle = document.getElementById('keep-links');
    const markdownPreview = document.getElementById('markdown-preview');
    const copyBtn = document.getElementById('copy-btn');
    const downloadBtn = document.getElementById('download-btn');
    
    // State
    let currentTitle = 'extracted-content';
    let isLightMode = false;
    let selectedMode = 'main'; // 'main' or 'full'

    // --- View Navigation ---
    function showEditor() {
        homeView.classList.add('hidden');
        editorView.classList.remove('hidden');
    }

    function showHome() {
        editorView.classList.add('hidden');
        homeView.classList.remove('hidden');
    }

    openEditorBtn.addEventListener('click', showEditor);
    backBtn.addEventListener('click', showHome);

    // --- Theme Toggle ---
    themeBtn.addEventListener('click', () => {
        isLightMode = !isLightMode;
        document.body.classList.toggle('light-mode', isLightMode);
        
        const svg = themeBtn.querySelector('svg');
        if (isLightMode) {
            svg.innerHTML = `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>`;
        } else {
            svg.innerHTML = `
                <circle cx="12" cy="12" r="5"></circle>
                <line x1="12" y1="1" x2="12" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="23"></line>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                <line x1="1" y1="12" x2="3" y2="12"></line>
                <line x1="21" y1="12" x2="23" y2="12"></line>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
            `;
        }
    });

    // --- Mode Selection ---
    modeRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            selectedMode = e.target.value;
            if (selectedMode === 'main') {
                convertBtnText.textContent = 'Convert Main Content';
                convertDesc.textContent = 'Converts just the article — skips nav and sidebars.';
            } else {
                convertBtnText.textContent = 'Convert Full Page';
                convertDesc.textContent = 'Converts everything on the page including menus.';
            }
        });
    });

    // --- Footer Buttons State ---
    function updateFooterButtons() {
        const hasContent = markdownPreview.value.trim().length > 0;
        copyBtn.disabled = !hasContent;
        downloadBtn.disabled = !hasContent;
    }
    markdownPreview.addEventListener('input', updateFooterButtons);

    // --- Conversion Logic ---
    async function injectDependencies(tabId) {
        await chrome.scripting.executeScript({
            target: { tabId },
            files: ['libs/Readability.js', 'libs/turndown.js', 'scripts/content.js']
        });
    }

    convertBtn.addEventListener('click', async () => {
        const loader = convertBtn.querySelector('.loader');
        const icon = convertBtn.querySelector('svg');
        const sparkle = convertBtn.querySelector('.sparkle-icon');

        convertBtn.disabled = true;
        icon.style.display = 'none';
        sparkle.style.display = 'none';
        loader.style.display = 'block';
        
        markdownPreview.value = 'Extracting content...';
        showEditor();

        try {
            let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab || tab.url.startsWith('chrome://')) throw new Error("Cannot run on this page.");

            await injectDependencies(tab.id);

            const response = await chrome.tabs.sendMessage(tab.id, {
                action: 'extract',
                mode: selectedMode,
                keepLinks: keepLinksToggle.checked
            });

            if (response && response.error) throw new Error(response.error);

            if (response && response.markdown) {
                markdownPreview.value = response.markdown;
                currentTitle = (response.title || 'extracted-content').replace(/[^a-z0-9]/gi, '_').toLowerCase();
            } else {
                throw new Error("Failed to extract content.");
            }
        } catch (error) {
            console.error(error);
            markdownPreview.value = `Error: ${error.message}`;
        } finally {
            convertBtn.disabled = false;
            icon.style.display = 'block';
            sparkle.style.display = 'block';
            loader.style.display = 'none';
            updateFooterButtons();
        }
    });

    // --- Select Section Logic ---
    selectSectionBtn.addEventListener('click', async () => {
        try {
            let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab || tab.url.startsWith('chrome://')) throw new Error("Cannot run on this page.");
            
            await injectDependencies(tab.id);
            
            // Tell the content script to enter selection mode
            await chrome.tabs.sendMessage(tab.id, {
                action: 'select-section',
                keepLinks: keepLinksToggle.checked
            });
            
            // Close the popup so the user can interact with the page
            window.close();
            
        } catch (error) {
            console.error(error);
        }
    });
    
    // Listen for incoming messages (e.g. from the select-section mode)
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === 'selection-complete') {
            // Note: If the popup is closed, it won't receive this message.
            // In a full implementation, the content script handles the download directly
            // or opens a new tab for the editor. We'll handle this in content.js.
        }
    });

    // --- Copy / Download Actions ---
    copyBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(markdownPreview.value);
            const copyText = document.getElementById('copy-text');
            copyText.textContent = 'Copied!';
            setTimeout(() => copyText.textContent = 'Copy', 2000);
        } catch (err) {
            console.error('Failed to copy: ', err);
        }
    });

    downloadBtn.addEventListener('click', async () => {
        const blob = new Blob([markdownPreview.value], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        await chrome.downloads.download({
            url: url,
            filename: `${currentTitle}.md`,
            saveAs: false
        });
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
});
