/* Código próprio de csv-to-json.html. Fica em arquivo (e não num <script> dentro do HTML) por causa da CSP. */
const input=document.getElementById('csvInput'), output=document.getElementById('jsonOutput');
function parseCsv(text){
  const lines=text.trim().split(/\r?\n/).filter(Boolean);
  if(!lines.length) return [];
  const sep=lines[0].includes(';')?';':',';
  const headers=lines[0].split(sep).map(h=>h.trim());
  return lines.slice(1).map(line=>{
    const values=line.split(sep);
    return Object.fromEntries(headers.map((h,i)=>[h,(values[i]||'').trim()]));
  });
}
document.getElementById('convertBtn').onclick=()=>{output.textContent=JSON.stringify(parseCsv(input.value),null,2)};
document.getElementById('downloadBtn').onclick=()=>{
  const blob=new Blob([output.textContent],{type:'application/json;charset=utf-8'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='csv-convertido.json'; a.click();
  URL.revokeObjectURL(a.href);
};
