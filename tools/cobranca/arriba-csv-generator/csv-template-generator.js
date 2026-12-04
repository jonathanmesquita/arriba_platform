/* Código próprio de csv-template-generator.html. Fica em arquivo (e não num <script> dentro do HTML) por causa da CSP. */
(() => {
  const kicker = document.querySelector(".hero .kicker");
  const heroTitle = document.querySelector(".hero h1");
  const heroText = document.querySelector(".hero p");
  const original = { kicker: kicker?.innerHTML, heroTitle: heroTitle?.innerHTML, heroText: heroText?.innerHTML };

  document.getElementById("layoutSelect")?.addEventListener("change", (event) => {
    const isBmp = event.target.value === "resumo-contrato-bmp";
    document.getElementById("layoutPanels")?.classList.toggle("hidden", isBmp);
    document.getElementById("bmpPanels")?.classList.toggle("hidden", !isBmp);

    if (isBmp) {
      if (kicker) kicker.textContent = "Cobrança · 02-Resumo Contrato BMP · Massa fictícia";
      if (heroTitle) heroTitle.textContent = "Gerador CSV — Resumo Contrato BMP";
      if (heroText) heroText.textContent = "Gere um CSV de Resumo de Contrato BMP com dados fictícios (mesmo cabeçalho e separador \";\" do layout real), para testes de importação sem usar dados reais de clientes.";
    } else {
      if (kicker) kicker.innerHTML = original.kicker;
      if (heroTitle) heroTitle.innerHTML = original.heroTitle;
      if (heroText) heroText.innerHTML = original.heroText;
    }
  });
})();
