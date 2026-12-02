/* Shared damage-diagram presentation and the private editor. No network access. */
(() => {
  'use strict';
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const copy=value=>JSON.parse(JSON.stringify(value));
  const blank=()=>({value:'',marker:'none'});
  function description(cell,row,col){return `Row ${row+1}, column ${col+1}: ${cell.value||'blank'}${cell.marker==='none'?'':`, start ${cell.marker==='dot'?'dot':'thick border'}`}`;}
  function dot(cell){const n=node('span','●','damage-dot');n.setAttribute('aria-hidden','true');if(!cell.value)n.classList.add('centred');return n;}
  function render(grids,{compact=false}={}) {
    const list=node('div',undefined,'damage-diagrams'+(compact?' compact':''));
    for(const [index,grid] of (grids||[]).entries()) {
      if(!grid.cells?.some(row=>row.some(cell=>cell!==null)))continue;
      const figure=node('figure',undefined,'damage-figure'),label=grid.label||`Damage grid ${index+1}`;
      if(grid.label)figure.append(node('figcaption',grid.label));
      const board=node('div',undefined,'damage-board');board.setAttribute('role','table');board.setAttribute('aria-label',label);
      const width=Math.max(...grid.cells.map(row=>row.length));board.style.gridTemplateColumns=`repeat(${width},var(--damage-cell-size))`;
      board.setAttribute('aria-rowcount',grid.cells.length);board.setAttribute('aria-colcount',width);
      for(const [r,row] of grid.cells.entries()){
        const rowNode=node('div',undefined,'damage-row');rowNode.setAttribute('role','row');
        for(let c=0;c<width;c++) {
          const cell=row[c];
          if(!cell){const gap=node('span',undefined,'damage-gap');gap.setAttribute('aria-hidden','true');rowNode.append(gap);continue;}
          const box=node('div',undefined,'damage-cell');box.dataset.marker=cell.marker;box.setAttribute('role','cell');box.setAttribute('aria-rowindex',r+1);box.setAttribute('aria-colindex',c+1);box.setAttribute('aria-label',description(cell,r,c));box.title=description(cell,r,c);
          box.append(node('span',cell.value,'damage-value'));if(cell.marker==='dot')box.append(dot(cell));rowNode.append(box);
        }
        board.append(rowNode);
      }
      figure.append(board);const scroll=node('div',undefined,'damage-scroll');scroll.append(figure);list.append(scroll);
    }
    return list;
  }
  function editor(initial,{onChange=()=>{},face='Front'}={}) {
    let grids=copy(initial||[]),touched=false;
    const root=node('section',undefined,'damage-editor');root.dataset.face=face.toLowerCase();root.setAttribute('aria-label',`${face} damage grids`);
    const header=node('div',undefined,'damage-editor-heading'),title=node('h3','Damage grids'),add=node('button','Add grid');add.type='button';header.append(title,add);root.append(header);
    const contents=node('div');root.append(contents);
    const changed=()=>{touched=true;onChange();};
    function renderEditors() {
      contents.replaceChildren();add.disabled=grids.length>=12;
      for(const [index,grid] of grids.entries()) {
        let shape=false,selected=null;
        const group=node('section',undefined,'damage-grid-editor');group.dataset.index=index;
        const top=node('div',undefined,'damage-grid-heading'),caption=node('strong',`Grid ${index+1}`),duplicate=node('button','Duplicate'),remove=node('button','Remove grid');duplicate.type=remove.type='button';duplicate.disabled=grids.length>=12;top.append(caption,duplicate,remove);group.append(top);
        const options=node('div',undefined,'damage-options'),label=node('label','Label (optional)'),labelInput=node('input');labelInput.maxLength=120;labelInput.value=grid.label;labelInput.setAttribute('aria-label',`${face} grid ${index+1} label`);label.append(labelInput);options.append(label);
        labelInput.addEventListener('input',()=>{grid.label=labelInput.value;changed();});
        const rowsLabel=node('label','Rows'),rows=node('input'),colsLabel=node('label','Columns'),cols=node('input'),resize=node('button','Resize');resize.type='button';
        for(const input of [rows,cols]){input.type='number';input.min='1';input.max='20';input.step='1';input.inputMode='numeric';}
        rows.value=grid.cells.length;cols.value=Math.max(...grid.cells.map(row=>row.length));rowsLabel.append(rows);colsLabel.append(cols);options.append(rowsLabel,colsLabel,resize);group.append(options);
        const tools=node('div',undefined,'damage-tools'),shapeLabel=node('label',undefined,'check'),shapeBox=node('input');shapeBox.type='checkbox';shapeLabel.append(shapeBox,document.createTextNode('Edit shape'));tools.append(shapeLabel);
        const position=node('span','Select a cell','small muted'),markerLabel=node('label','Start marker'),marker=node('select');
        for(const [value,text] of [['none','None'],['dot','Dot'],['border','Thick border']])marker.add(new Option(text,value));
        marker.setAttribute('aria-label',`${face} grid ${index+1} start marker`);marker.disabled=true;markerLabel.append(marker);const erase=node('button','Remove cell');erase.type='button';erase.disabled=true;tools.append(position,markerLabel,erase);group.append(tools);
        const scroll=node('div',undefined,'damage-scroll'),board=node('div',undefined,'damage-board editing');board.setAttribute('aria-label',`${face} grid ${index+1} cells`);scroll.append(board);group.append(scroll);contents.append(group);
        function selection(r,c){selected=[r,c];const cell=grid.cells[r]?.[c];position.textContent=`Row ${r+1}, column ${c+1}`;marker.disabled=erase.disabled=!cell;marker.value=cell?.marker||'none';board.querySelectorAll('.damage-cell').forEach(n=>n.classList.toggle('active',Number(n.dataset.row)===r&&Number(n.dataset.col)===c));}
        function drawCells(focus=null) {
          board.replaceChildren();board.style.gridTemplateColumns=`repeat(${grid.cells[0].length},var(--damage-cell-size))`;
          for(const [r,row] of grid.cells.entries())for(const [c,cell] of row.entries()) {
            const box=node('div',undefined,cell?'damage-cell':'damage-gap');box.dataset.row=r;box.dataset.col=c;
            if(cell)box.dataset.marker=cell.marker;
            if(!cell||shape) {
              const button=node('button',cell?cell.value||' ': '+',cell?'damage-shape-cell':'damage-add-cell');button.type='button';button.setAttribute('aria-label',`${cell?'Remove':'Add'} cell row ${r+1} column ${c+1}`);
              if(cell?.marker==='dot')button.append(dot(cell));
              button.addEventListener('click',()=>{grid.cells[r][c]=cell?null:blank();changed();drawCells(shape?null:[r,c]);selection(r,c);});box.append(button);
            } else {
              const input=node('input');input.value=cell.value;input.maxLength=24;input.setAttribute('aria-label',`${face} grid ${index+1} row ${r+1} column ${c+1}`);input.autocomplete='off';input.spellcheck=false;
              input.addEventListener('focus',()=>selection(r,c));input.addEventListener('input',()=>{cell.value=input.value;box.querySelector('.damage-dot')?.classList.toggle('centred',!input.value);changed();});box.append(input);if(cell.marker==='dot')box.append(dot(cell));
            }
            board.append(box);
          }
          if(selected)selection(...selected);
          if(focus)board.querySelector(`[data-row="${focus[0]}"][data-col="${focus[1]}"] input`)?.focus({preventScroll:true});
        }
        shapeBox.addEventListener('change',()=>{shape=shapeBox.checked;drawCells();});
        marker.addEventListener('change',()=>{if(!selected)return;const cell=grid.cells[selected[0]]?.[selected[1]];if(!cell)return;cell.marker=marker.value;changed();drawCells();marker.focus({preventScroll:true});});
        erase.addEventListener('click',()=>{if(!selected)return;grid.cells[selected[0]][selected[1]]=null;changed();drawCells();});
        resize.addEventListener('click',()=>{
          const nr=Number(rows.value),nc=Number(cols.value);if(!Number.isInteger(nr)||!Number.isInteger(nc)||nr<1||nc<1||nr>20||nc>20){rows.reportValidity();cols.reportValidity();return;}
          const trimmed=grid.cells.some((row,r)=>row.some((cell,c)=>(r>=nr||c>=nc)&&cell&&(cell.value||cell.marker!=='none')));
          if(trimmed&&!confirm('Resizing will remove filled or marked cells. Continue?'))return;
          grid.cells=Array.from({length:nr},(_,r)=>Array.from({length:nc},(_,c)=>r<grid.cells.length&&c<grid.cells[r].length?grid.cells[r][c]:blank()));selected=null;marker.disabled=erase.disabled=true;position.textContent='Select a cell';changed();drawCells();
        });
        duplicate.addEventListener('click',()=>{grids.splice(index+1,0,copy(grid));changed();renderEditors();});
        remove.addEventListener('click',()=>{if(grid.cells.some(row=>row.some(cell=>cell&&(cell.value||cell.marker!=='none')))&&!confirm('Remove this damage grid?'))return;grids.splice(index,1);changed();renderEditors();});
        drawCells();
      }
    }
    add.addEventListener('click',()=>{grids.push({label:'',cells:Array.from({length:3},()=>Array.from({length:3},blank))});changed();renderEditors();contents.lastElementChild?.querySelector('.damage-cell input')?.focus();});
    renderEditors();
    return {element:root,get touched(){return touched;},getData:()=>copy(grids),setData(value){grids=copy(value||[]);renderEditors();}};
  }
  window.DamageGrids=Object.freeze({render,editor});
})();
