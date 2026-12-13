// ==UserScript==
// @name         SSE Group - Copy South City Variants as Image
// @namespace    https://ssegroup.com.my/
// @version      1.2.1
// @description  Select and copy South City product variant columns as PNG
// @match        https://ssegroup.com.my/dealers/orders/new*
// @require      https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/LiewCT/SSE_Sales_Check/main/sse-tampermonkey-copy-image.user.js
// @downloadURL  https://raw.githubusercontent.com/LiewCT/SSE_Sales_Check/main/sse-tampermonkey-copy-image.user.js
// ==/UserScript==

(function () {
    'use strict';

    const TABLE_SELECTOR = '.create-order-v2-variants-table';
    const BUTTON_ID = 'tm-copy-south-city-image';
    const COLUMNS = [2, 3, 4, 5, 8, 9];
    const selectedRows = new Set();
    const initializedRows = new WeakSet();

    function getSouthCityRows() {
        return [...document.querySelectorAll(
            `${TABLE_SELECTOR} tbody tr`
        )].filter(row =>
            row.cells[0]?.textContent.trim().toLowerCase() === 'south city'
        );
    }

    function updateRowStyle(row) {
        const selected = selectedRows.has(row);
        const outline = selected ? '2px solid #198754' : '';
        const offset = selected ? '-2px' : '';

        if (row.style.outline !== outline) row.style.outline = outline;
        if (row.style.outlineOffset !== offset) row.style.outlineOffset = offset;
    }

    function updateSelectionCount() {
        const button = document.getElementById(BUTTON_ID);
        if (!button) return;

        const count = getSouthCityRows().filter(row =>
            selectedRows.has(row)
        ).length;

        button.textContent = `📋 Copy Selected as Image (${count})`;
    }



    function initializeRows() {
        const rows = getSouthCityRows();

        rows.forEach(row => {
            if (!initializedRows.has(row)) {
                initializedRows.add(row);

                const quantity = row.cells[5]?.textContent.trim().toLowerCase();
                const isOutOfStock = quantity === '0' || quantity === 'no stock';

                if (!isOutOfStock) {
                    selectedRows.add(row);
                }

                row.style.cursor = 'pointer';
                row.title = 'Click to select or deselect this row';

                row.addEventListener('click', e => {
                    if (e.target.closest('button, input, a, select, textarea, label')) return;

                    if (selectedRows.has(row)) {
                        selectedRows.delete(row);
                    } else {
                        selectedRows.add(row);
                    }

                    updateRowStyle(row);
                    updateSelectionCount();
                });
            }

            updateRowStyle(row);
        });

        updateSelectionCount();
    }

    function addCopyButton() {
        if (document.getElementById(BUTTON_ID)) return;
        if (!document.querySelector(TABLE_SELECTOR)) return;

        const button = document.createElement('button');
        button.id = BUTTON_ID;
        button.type = 'button';
        button.textContent = '📋 Copy Selected as Image';

        Object.assign(button.style, {
            position: 'fixed',
            top: '90px',
            right: '20px',
            zIndex: '999999',
            padding: '12px 18px',
            background: '#198754',
            color: '#fff',
            border: '0',
            borderRadius: '6px',
            boxShadow: '0 2px 8px #0003',
            fontSize: '14px',
            fontWeight: 'bold',
            cursor: 'pointer'
        });


        button.addEventListener('click', async () => {
            const originalText = button.textContent;
            button.disabled = true;
            button.textContent = 'Preparing image...';
            button.style.background = '#0d6efd';

            try {
                await copySouthCityTable();

                button.textContent = '✓ Image Copied Successfully!';
                button.style.background = '#198754';

                setTimeout(() => {
                    button.textContent = originalText;
                    button.style.background = '#198754';
                    button.disabled = false;
                }, 2500);

            } catch (error) {
                console.error('[SSE Copy Image]', error);
                button.textContent = '✕ Copy Failed!';
                button.style.background = '#dc3545';

                setTimeout(() => {
                    button.textContent = originalText;
                    button.style.background = '#198754';
                    button.disabled = false;
                }, 2500);

                alert('Copy failed: ' + error.message);
            }
        });

        document.body.appendChild(button);
        updateSelectionCount();
    }

    async function copySouthCityTable() {
        const sourceTable = document.querySelector(TABLE_SELECTOR);

        if (!sourceTable) throw new Error('Variants table not found.');

        const output = document.createElement('table');

        Object.assign(output.style, {
            borderCollapse: 'collapse',
            width: 'max-content',
            background: '#fff',
            color: '#212529',
            fontFamily: 'Arial, sans-serif',
            fontSize: '14px'
        });

        const sourceHeaders = sourceTable.querySelectorAll('thead th');
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');

        COLUMNS.forEach(index => {
            const sourceHeader = sourceHeaders[index];
            if (!sourceHeader) return;

            const th = document.createElement('th');
            th.textContent = sourceHeader.textContent.trim();
            headerRow.appendChild(th);
        });

        thead.appendChild(headerRow);
        output.appendChild(thead);

        const tbody = document.createElement('tbody');
        let matchedRows = 0;

        sourceTable.querySelectorAll('tbody tr').forEach(row => {
            if (!selectedRows.has(row)) return;

            const branch = row.cells[0]?.textContent.trim().toLowerCase();
            if (branch !== 'south city') return;

            matchedRows++;

            const newRow = document.createElement('tr');

            COLUMNS.forEach(index => {
                const originalCell = row.cells[index];
                const td = document.createElement('td');

                if (!originalCell) {
                    newRow.appendChild(td);
                    return;
                }

                const computed = getComputedStyle(originalCell);

                Object.assign(td.style, {
                    border: '1px solid #adb5bd',
                    padding: '8px 10px',
                    textAlign: 'left',
                    verticalAlign: 'middle',
                    backgroundColor: computed.backgroundColor,
                    color: '#212529',
                    whiteSpace: 'normal'
                });

                if (index === 4) {
                    const sourceImage = originalCell.querySelector('img');

                    if (sourceImage) {
                        const img = document.createElement('img');
                        img.src = sourceImage.currentSrc || sourceImage.src;
                        img.alt = sourceImage.alt || '';
                        img.width = 60;
                        img.height = 60;

                        Object.assign(img.style, {
                            width: '60px',
                            height: '60px',
                            objectFit: 'cover',
                            display: 'block'
                        });

                        td.appendChild(img);
                    }
                } else if (index === 2) {
                    const code = originalCell.cloneNode(true);

                    code.querySelectorAll(
                        'button, input, script, .tm-copy-btn'
                    ).forEach(el => el.remove());

                    td.innerHTML = code.innerHTML;

                    td.querySelectorAll('.tm-code-difference').forEach(el => {
                        el.style.color = '#dc3545';
                        el.style.fontWeight = 'bold';
                    });
                } else if (index === 9) {
                    const discount = originalCell.querySelector(
                        '.tm-discount-value'
                    );

                    td.textContent = discount
                        ? discount.textContent.trim()
                        : originalCell.textContent.trim();

                    td.style.color = '#198754';
                    td.style.fontWeight = 'bold';
                } else {
                    td.textContent = originalCell.textContent.trim();
                }

                newRow.appendChild(td);
            });

            tbody.appendChild(newRow);
        });

        if (!matchedRows) {
            throw new Error('No selected South City rows found.');
        }

        output.appendChild(tbody);

        output.querySelectorAll('thead th').forEach(th => {
            Object.assign(th.style, {
                border: '1px solid #adb5bd',
                padding: '10px',
                backgroundColor: '#ffffff',
                color: '#000000',
                fontWeight: 'bold',
                textAlign: 'left',
                whiteSpace: 'nowrap'
            });
        });

        const container = document.createElement('div');

        Object.assign(container.style, {
            position: 'fixed',
            left: '-100000px',
            top: '0',
            padding: '16px',
            width: 'max-content',
            backgroundColor: '#ffffff',
            zIndex: '-1'
        });

        container.appendChild(output);
        document.body.appendChild(container);

        try {
            const images = Array.from(output.querySelectorAll('img'));

            await Promise.all(images.map(img => {
                if (img.complete && img.naturalWidth > 0) {
                    return Promise.resolve();
                }

                return new Promise(resolve => {
                    img.onload = resolve;
                    img.onerror = resolve;
                });
            }));

            const canvas = await html2canvas(container, {
                backgroundColor: '#ffffff',
                scale: 2,
                useCORS: true,
                logging: false
            });

            const blob = await new Promise((resolve, reject) => {
                canvas.toBlob(image => {
                    if (image) resolve(image);
                    else reject(new Error('Could not generate PNG.'));
                }, 'image/png');
            });

            if (!navigator.clipboard?.write || !window.ClipboardItem) {
                throw new Error(
                    'Image clipboard is unsupported in this browser.'
                );
            }

            const html = output.outerHTML;

            const clipboardItem = new ClipboardItem({
                'image/png': blob,
                'text/html': new Blob(
                    [html],
                    { type: 'text/html' }
                ),
                'text/plain': new Blob(
                    [
                        Array.from(output.querySelectorAll('tbody tr'))
                            .map(row => {
                                const cells = row.querySelectorAll('td');
                                return [cells[5]?.innerText.trim()].join('\t');
                            })
                            .join('\n')
                    ],
                    { type: 'text/plain' }
                )
            });

            await navigator.clipboard.write([clipboardItem]);

        } finally {
            container.remove();
        }
    }

    let updatePending = false;

    const observer = new MutationObserver(() => {
        if (updatePending) return;
        updatePending = true;

        requestAnimationFrame(() => {
            updatePending = false;
            addCopyButton();
            initializeRows();
        });
    });

    function start() {
        addCopyButton();
        initializeRows();

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    if (document.body) {
        start();
    } else {
        document.addEventListener('DOMContentLoaded', start, { once: true });
    }
})();
