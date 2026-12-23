// ==UserScript==
// @name         SSE Discount, Stock, Code & Smart Search Highlight
// @namespace    sse-discount
// @version      3.6.3
// @description  Discount, stock warning, South City highlight, code difference, smart search highlighting, auto CASH dealer selection, review cart 10% price/total and credit refund price
// @match        https://ssegroup.com.my/dealers/orders/new*
// @match        https://www.ssegroup.com.my/dealers/orders/new*
// @match        https://ssegroup.com.my/credits/create*
// @match        https://www.ssegroup.com.my/credits/create*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/LiewCT/SSE_Sales_Check/main/sse-tampermonkey.user.js
// @downloadURL  https://raw.githubusercontent.com/LiewCT/SSE_Sales_Check/main/sse-tampermonkey.user.js
// ==/UserScript==

(() => {
'use strict';

const UPDATE_INTERVAL = 500;

function addStyles(){
  if(document.getElementById('tm-sse-style')) return;

  const style = document.createElement('style');
  style.id = 'tm-sse-style';

  style.textContent = `
    @keyframes tmStockWarning{
      0%,100%{
        opacity:1;
        transform:scale(1)
      }
      50%{
        opacity:.3;
        transform:scale(1.1)
      }
    }

    .tm-no-stock{
      color:#dc3545!important;
      font-size:16px!important;
      font-weight:bold!important;
      white-space:nowrap;
      animation:tmStockWarning .8s infinite
    }


    .tm-copy-btn{
      margin-left:7px;
      padding:2px 5px;
      border:0;
      background:transparent;
      color:#007bff;
      font-size:15px;
      cursor:pointer
    }

    .tm-copy-btn:hover{
      transform:scale(1.2)
    }

    .tm-copy-success{
      color:#198754!important
    }

    .tm-code-difference{
      color:#dc3545!important;
      font-weight:bold
    }

    .tm-search-match{
      color:#dc3545!important;
      font-weight:bold
    }
  `;

  document.head.appendChild(style);
}

async function copyPureText(value,button){
  const text = String(value).trim();

  try{
    await navigator.clipboard.writeText(text);
  }catch(error){
    const textarea = document.createElement('textarea');

    textarea.value = text;
    textarea.setAttribute('readonly','');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';

    document.body.appendChild(textarea);

    textarea.select();
    textarea.setSelectionRange(
      0,
      textarea.value.length
    );

    try{
      document.execCommand('copy');
    }catch(e){
      console.error('Copy failed:',e);
    }

    textarea.remove();
  }

  const originalHTML = button.innerHTML;

  button.innerHTML = 'âœ“';
  button.classList.add('tm-copy-success');

  setTimeout(()=>{
    button.innerHTML = originalHTML;
    button.classList.remove('tm-copy-success');
  },1000);
}

function parseMoney(value){
  const number = Number(
    String(value)
      .replace(/,/g,'')
      .replace(/[^0-9.-]/g,'')
  );

  return Number.isFinite(number)
    ? number
    : NaN;
}

function commonPrefix(values){
  if(!values.length) return '';

  let prefix = values[0];

  for(const value of values.slice(1)){
    while(
      prefix &&
      !value.startsWith(prefix)
    ){
      prefix = prefix.slice(0,-1);
    }
  }

  return prefix;
}

function commonSuffix(values,prefixLength){
  if(!values.length) return '';

  let suffix =
    values[0].slice(prefixLength);

  for(const value of values.slice(1)){
    const remaining =
      value.slice(prefixLength);

    while(
      suffix &&
      !remaining.endsWith(suffix)
    ){
      suffix = suffix.slice(1);
    }
  }

  return suffix;
}

function highlightCodeDifferences(rows){
  const codes = [];

  rows.forEach(row=>{
    const cell = row.children[2];

    if(!cell) return;

    if(
      cell.dataset.originalCode === undefined
    ){
      cell.dataset.originalCode =
        cell.textContent.trim();
    }

    const code =
      cell.dataset.originalCode;

    if(code){
      codes.push(code);
    }
  });

  const uniqueCodes =
    [...new Set(codes)];

  if(uniqueCodes.length < 2){
    rows.forEach(row=>{
      const cell = row.children[2];

      if(!cell) return;

      const original =
        cell.dataset.originalCode;

      if(
        original &&
        cell.dataset.highlighted === 'true'
      ){
        cell.textContent = original;
        cell.dataset.highlighted = 'false';
        cell.dataset.highlightSignature = '';
      }
    });

    return;
  }

  const prefix =
    commonPrefix(uniqueCodes);

  const suffix =
    commonSuffix(
      uniqueCodes,
      prefix.length
    );

  const signature =
    JSON.stringify([
      uniqueCodes,
      prefix,
      suffix
    ]);

  rows.forEach(row=>{
    const cell = row.children[2];

    if(!cell) return;

    const code =
      cell.dataset.originalCode ||
      cell.textContent.trim();

    if(
      cell.dataset.highlightSignature ===
      signature
    ){
      return;
    }

    const differentEnd =
      suffix
        ? code.length - suffix.length
        : code.length;

    const different =
      code.slice(
        prefix.length,
        differentEnd
      );

    cell.innerHTML = '';

    if(prefix){
      const span =
        document.createElement('span');

      span.textContent = prefix;

      cell.appendChild(span);
    }

    if(different){
      const span =
        document.createElement('span');

      span.className =
        'tm-code-difference';

      span.textContent = different;

      cell.appendChild(span);
    }

    if(suffix){
      const span =
        document.createElement('span');

      span.textContent = suffix;

      cell.appendChild(span);
    }

    cell.dataset.highlightSignature =
      signature;

    cell.dataset.highlighted =
      'true';
  });
}

function getSearchTokens(searchValue){
  return searchValue
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function highlightSearchResults(){
  const searchInput =
    document.querySelector(
      '#searchProducts'
    );

  const dropdown =
    document.querySelector(
      '#searchProductsDropdown'
    );

  if(!searchInput || !dropdown) return;

  const searchValue =
    searchInput.value.trim();

  if(!searchValue){
    dropdown
      .querySelectorAll(
        '.create-order-v2-dropdown-item'
      )
      .forEach(item=>{
        if(
          item.dataset.originalName !==
          undefined
        ){
          const original =
            item.dataset.originalName;

          if(
            item.textContent !== original
          ){
            item.textContent = original;
          }

          item.dataset.searchHighlight = '';
        }
      });

    return;
  }

  const tokens =
    getSearchTokens(searchValue);

  if(!tokens.length) return;

  const escapedTokens =
    tokens.map(token=>
      token.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      )
    );

  const regex =
    new RegExp(
      `(${escapedTokens.join('|')})`,
      'gi'
    );

  dropdown
    .querySelectorAll(
      '.create-order-v2-dropdown-item'
    )
    .forEach(item=>{

      if(
        item.dataset.originalName ===
        undefined
      ){
        item.dataset.originalName =
          item.dataset.productName ||
          item.textContent.trim();
      }

      const originalName =
        item.dataset.originalName;

      const signature =
        `${originalName}|||${searchValue}`;

      if(
        item.dataset.searchHighlight ===
        signature
      ){
        return;
      }

      regex.lastIndex = 0;

      const matches = [];
      let match;

      while(
        (match = regex.exec(originalName)) !==
        null
      ){
        matches.push({
          start: match.index,
          end:
            match.index +
            match[0].length
        });

        if(
          regex.lastIndex ===
          match.index
        ){
          regex.lastIndex++;
        }
      }

      if(!matches.length){
        if(
          item.textContent !== originalName
        ){
          item.textContent =
            originalName;
        }

        item.dataset.searchHighlight =
          signature;

        return;
      }

      matches.sort(
        (a,b)=>
          a.start-b.start ||
          a.end-b.end
      );

      const merged = [];

      matches.forEach(match=>{
        const last =
          merged[merged.length-1];

        if(
          !last ||
          match.start > last.end
        ){
          merged.push({
            start:match.start,
            end:match.end
          });
        }else{
          last.end =
            Math.max(
              last.end,
              match.end
            );
        }
      });

      const fragment =
        document.createDocumentFragment();

      let lastIndex = 0;

      merged.forEach(match=>{
        if(match.start > lastIndex){
          fragment.appendChild(
            document.createTextNode(
              originalName.slice(
                lastIndex,
                match.start
              )
            )
          );
        }

        const highlight =
          document.createElement('span');

        highlight.className =
          'tm-search-match';

        highlight.textContent =
          originalName.slice(
            match.start,
            match.end
          );

        fragment.appendChild(
          highlight
        );

        lastIndex = match.end;
      });

      if(
        lastIndex <
        originalName.length
      ){
        fragment.appendChild(
          document.createTextNode(
            originalName.slice(lastIndex)
          )
        );
      }

      item.replaceChildren(fragment);

      item.dataset.searchHighlight =
        signature;
    });
}

/*
 * ==========================================
 * AUTO SELECT CASH DEALER
 * ==========================================
 *
 * Types CASH into #searchDealer, waits for
 * the real SSE dropdown and clicks the FIRST
 * .create-order-v2-dropdown-item.
 */
function selectCashDealer(){
  const input =
    document.querySelector(
      '#searchDealer'
    );

  if(!input) return;

  if(
    input.dataset.cashSelected === 'true' ||
    input.dataset.cashSelecting === 'true'
  ){
    return;
  }

  input.dataset.cashSelecting = 'true';

  const setter =
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;

  if(setter){
    setter.call(input,'CASH');
  }else{
    input.value = 'CASH';
  }

  input.focus();

  input.dispatchEvent(
    new Event('input',{
      bubbles:true
    })
  );

  input.dispatchEvent(
    new Event('change',{
      bubbles:true
    })
  );

  let attempts = 0;

  const timer =
    setInterval(()=>{
      attempts++;

      const dropdown =
        document.querySelector(
          '#searchDealerDropdown'
        );

      const firstResult =
        dropdown?.querySelector(
          '.create-order-v2-dropdown-item'
        );

      if(firstResult){
        clearInterval(timer);

        firstResult.dispatchEvent(
          new MouseEvent('mousedown',{
            bubbles:true,
            cancelable:true,
            view:window
          })
        );

        firstResult.dispatchEvent(
          new MouseEvent('mouseup',{
            bubbles:true,
            cancelable:true,
            view:window
          })
        );

        firstResult.click();

        setTimeout(()=>{
          input.dataset.cashSelected =
            'true';

          input.dataset.cashSelecting =
            '';

          const productSearch =
            document.querySelector(
              '#searchProducts'
            );

          if(productSearch){
            productSearch.focus();
            productSearch.select();
          }
        },300);

        return;
      }

      if(attempts >= 50){
        clearInterval(timer);
        input.dataset.cashSelecting = '';
      }

    },100);
}

function updateStock(currentQtyCell){
  if(!currentQtyCell) return;

  let currentQty;

  if(
    currentQtyCell.dataset.originalQty !==
    undefined
  ){
    currentQty =
      Number(
        currentQtyCell.dataset.originalQty
      );
  }else{
    currentQty =
      Number(
        currentQtyCell.textContent
          .replace(/[^0-9.-]/g,'')
      );

    currentQtyCell.dataset.originalQty =
      currentQty;
  }

  if(currentQty === 0){
    if(
      !currentQtyCell.querySelector(
        '.tm-no-stock'
      )
    ){
      currentQtyCell.innerHTML =
        '<span class="tm-no-stock">⚠️ NO STOCK</span>';
    }

    return;
  }

  const noStockElement =
    currentQtyCell.querySelector(
      '.tm-no-stock'
    );

  if(noStockElement){
    currentQtyCell.textContent =
      String(currentQty);
  }
}

function updateBranchHighlight(row,branch){
  const isSouthCity =
    branch === 'South City';

  [...row.children].forEach(cell=>{
    if(isSouthCity){
      cell.style.backgroundColor = '#fff3cd';
      cell.style.fontSize = '16px';
      cell.style.fontWeight = 'bold';
    }else{
      cell.style.backgroundColor = '';
      cell.style.fontSize = '';
      cell.style.fontWeight = '';
    }
  });
}

function updateTable(){
  /*
   * Automatically select CASH dealer.
   */
  selectCashDealer();

  const table =
    document.querySelector(
      '.create-order-v2-variants-table'
    );

  if(!table) return;

  const rows = [
    ...document.querySelectorAll(
      '#variantsTableBody tr'
    )
  ];

  highlightCodeDifferences(rows);

  rows.forEach(row=>{
    const cells =
      row.children;

    const branch =
      cells[0]?.textContent.trim();

    const currentQtyCell =
      cells[5];

    const priceCell =
      row.querySelector(
        '.variant-price'
      );

    const qtyInput =
      row.querySelector(
        '.variant-qty'
      );

    if(
      !priceCell ||
      !currentQtyCell
    ){
      return;
    }

    updateBranchHighlight(
      row,
      branch
    );

    updateStock(
      currentQtyCell
    );

  });
}

addStyles();

updateTable();

setInterval(
  updateTable,
  UPDATE_INTERVAL
);

document.addEventListener(
  'input',
  event=>{

    if(
      event.target &&
      event.target.id ===
      'searchProducts'
    ){
      highlightSearchResults();
    }

  }
);

/*
 * Observe Product Search dropdown.
 */
const searchDropdown =
  document.querySelector(
    '#searchProductsDropdown'
  );

if(searchDropdown){
  const observer =
    new MutationObserver(
      mutations=>{
        let changed = false;

        for(
          const mutation of mutations
        ){
          if(
            mutation.type === 'childList' &&
            (
              mutation.addedNodes.length ||
              mutation.removedNodes.length
            )
          ){
            changed = true;
            break;
          }
        }

        if(changed){
          highlightSearchResults();
        }
      }
    );

  observer.observe(
    searchDropdown,
    {
      childList:true,
      subtree:true
    }
  );
}


highlightSearchResults();


})();
