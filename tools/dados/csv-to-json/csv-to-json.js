/* Código próprio de csv-to-json.html. Fica em arquivo (e não num <script> dentro do HTML) por causa da CSP. */
import { parseCsv } from './convert.js';

const input=document.getElementById('csvInput'), output=document.getElementById('jsonOutput');
document.getElementById('convertBtn').onclick=()=>{output.textContent=JSON.stringify(parseCsv(input.value),null,2)};
document.getElementById('downloadBtn').onclick=()=>{
  const blob=new Blob([output.textContent],{type:'application/json;charset=utf-8'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='csv-convertido.json'; a.click();
  URL.revokeObjectURL(a.href);
};
