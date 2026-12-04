/* Código próprio de hash-generator.html. Fica em arquivo (e não num <script> dentro do HTML) por causa da CSP. */
document.getElementById('hashBtn').onclick=async()=>{
  const txt=document.getElementById('hashInput').value;
  const data=new TextEncoder().encode(txt);
  const digest=await crypto.subtle.digest('SHA-256', data);
  const hash=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
  document.getElementById('hashOutput').textContent=hash;
};
