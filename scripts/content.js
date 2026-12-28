// Ensure we only add the listener once
if (!window.markdownSaverListenerAdded) {
    window.markdownSaverListenerAdded = true;

    // Helper: Configure Turndown and Convert
    function convertToMarkdown(htmlContent, keepLinks) {
        if (typeof TurndownService === 'undefined') throw new Error("Turndown library failed to load.");
        
        const turndownService = new TurndownService({
            headingStyle: 'atx',
            hr: '---',
            bulletListMarker: '-',
            codeBlockStyle: 'fenced'
        });

        if (!keepLinks) {
            turndownService.addRule('removeLinks', {
                filter: 'a',
                replacement: function (content) { return content; }
            });
        }
        return turndownService.turndown(htmlContent);
    }

    // Helper: Trigger Download directly from content script
    function triggerDownload(markdown, filename) {
        const blob = new Blob([markdown], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);
    }

    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === 'extract') {
            try {
                let markdown = "";
                let title = document.title || 'extracted-page';
                const documentClone = document.cloneNode(true);

                if (request.mode === 'full') {
                    // --- Full Page Mode ---
                    // Remove scripts, styles before passing to turndown for cleaner output
                    const elementsToRemove = documentClone.querySelectorAll('script, style, noscript, svg, nav');
                    elementsToRemove.forEach(el => el.remove());
                    markdown = convertToMarkdown(documentClone.body.innerHTML, request.keepLinks);
                    
                } else {
                    // --- Main Content Mode ---
                    if (typeof Readability === 'undefined') throw new Error("Readability library failed to load.");
                    const reader = new Readability(documentClone);
                    const article = reader.parse();
                    if (!article) throw new Error("Could not extract main content from this page.");
                    
                    title = article.title;
                    markdown = convertToMarkdown(article.content, request.keepLinks);
                    markdown = `# ${article.title}\n\n${markdown}`;

                    // Apply visual reader mode to the live page
                    document.head.innerHTML = `
                        <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
                        <title>${article.title}</title>
                        <style>
                            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #333; background-color: #fcfcfc; max-width: 800px; margin: 0 auto; padding: 40px 20px; font-size: 18px; }
                            h1 { font-size: 2.5em; margin-bottom: 0.5em; line-height: 1.2; }
                            img { max-width: 100%; height: auto; border-radius: 8px; margin: 20px 0; }
                            a { color: #3b82f6; text-decoration: none; }
                            a:hover { text-decoration: underline; }
                            blockquote { border-left: 4px solid #ccc; margin: 0; padding-left: 1em; color: #555; font-style: italic; }
                            pre { background: #f4f4f4; padding: 1em; overflow-x: auto; border-radius: 8px; }
                            code { background: #f4f4f4; padding: 0.2em 0.4em; border-radius: 4px; font-family: monospace; }
                            @media (prefers-color-scheme: dark) {
                                body { background-color: #1a1a1a; color: #e5e5e5; }
                                a { color: #60a5fa; }
                                blockquote { border-color: #444; color: #aaa; }
                                pre, code { background: #2d2d2d; }
                            }
                        </style>
                    `;
                    document.body.innerHTML = `<article><h1>${article.title}</h1>${article.content}</article>`;
                }

                sendResponse({ markdown, title });

            } catch (error) {
                console.error("Markdown Saver Error:", error);
                sendResponse({ error: error.message });
            }
            return true;
        }

        if (request.action === 'select-section') {
            // --- Interactive Section Selection ---
            // Inject selection styles
            const styleId = 'md-saver-selection-styles';
            if (!document.getElementById(styleId)) {
                const style = document.createElement('style');
                style.id = styleId;
                style.textContent = `
                    .md-saver-hover {
                        outline: 3px dashed #82aaff !important;
                        background-color: rgba(130, 170, 255, 0.15) !important;
                        cursor: crosshair !important;
                        transition: outline 0.1s, background-color 0.1s;
                    }
                `;
                document.head.appendChild(style);
            }

            let hoveredElement = null;

            const onMouseOver = (e) => {
                if (hoveredElement) hoveredElement.classList.remove('md-saver-hover');
                hoveredElement = e.target;
                hoveredElement.classList.add('md-saver-hover');
            };

            const onMouseOut = (e) => {
                if (hoveredElement) hoveredElement.classList.remove('md-saver-hover');
                hoveredElement = null;
            };

            const onClick = (e) => {
                e.preventDefault();
                e.stopPropagation();

                // Clean up listeners and styles
                document.removeEventListener('mouseover', onMouseOver, true);
                document.removeEventListener('mouseout', onMouseOut, true);
                document.removeEventListener('click', onClick, true);
                
                const styleEl = document.getElementById(styleId);
                if (styleEl) styleEl.remove();
                if (hoveredElement) hoveredElement.classList.remove('md-saver-hover');

                const targetElement = e.target;
                
                // Convert to markdown
                try {
                    const markdown = convertToMarkdown(targetElement.outerHTML, request.keepLinks);
                    const safeTitle = (document.title || 'selected-section').replace(/[^a-z0-9]/gi, '_').toLowerCase();
                    
                    // Directly download the selected portion
                    triggerDownload(markdown, `${safeTitle}_selection.md`);
                    
                    // Optional visual feedback
                    targetElement.style.outline = '3px solid #4ade80';
                    setTimeout(() => { targetElement.style.outline = ''; }, 1000);
                } catch (err) {
                    console.error("Error during selection conversion", err);
                    alert("Failed to convert the selected section to Markdown.");
                }
            };

            // Attach listeners in capturing phase
            document.addEventListener('mouseover', onMouseOver, true);
            document.addEventListener('mouseout', onMouseOut, true);
            document.addEventListener('click', onClick, true);
            
            // We don't send a response immediately, the action is completed async via click
            return true;
        }
    });
}
