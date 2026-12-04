/* Código próprio de index.html. Fica em arquivo (e não num <script> dentro do HTML) por causa da CSP. */
document.getElementById("enterpriseMenuOpenProducts")?.addEventListener("click", () => {
    document.getElementById("enterpriseMenuToggle")?.click();
});

(() => {
    const hero = document.querySelector(".portfolio-hero");
    if (!hero) return;

    const slides = [
        {
            eyebrow: "Protótipo de estudos",
            title: "Ferramentas técnicas que rodam inteiras no navegador.",
            copy: "Validadores de arquivo bancário e CSV, simulador SQL, editor com preview ao vivo e um chat com IA — sem servidor no meio, sem dado de ninguém saindo da máquina.",
            primary: { label: "Ver as ferramentas", href: "#tools-section", icon: "fa-table-list" },
            secondary: { label: "Ver a arquitetura", href: "pages/case-study/arriba-platform.html" },
            cover: "assets/img/capas-wallpaper-menus/arriba-hero-card.webp",
            bg: "assets/img/capas-wallpaper-menus/arriba-hero-bg.webp",
            coverLabel: "Portal de ferramentas",
            dashboard: "Arquivo lido e conferido campo a campo, no navegador",
            question: "Qual arquivo precisa ser validado agora?",
            accent: "#D9A93C",   // mostarda: 7,73 de contraste sobre a faixa escura
            deep: "#241C17",     // charcoal terroso, no lugar do cinza frio
            summary: "Ferramentas de dados, SQL e front-end que rodam no navegador."
        }
    ];

    const eyebrow = hero.querySelector(".hero-eyebrow");
    const title = hero.querySelector("h1");
    const copy = hero.querySelector("p");
    const actions = hero.querySelector(".hero-actions");
    const primary = actions?.querySelector(".enterprise-btn-primary");
    const secondary = actions?.querySelector(".enterprise-btn-secondary");
    const dashboardTitle = hero.querySelector(".dashboard-header strong");
    const assistantQuestion = hero.querySelector(".assistant-question span");
    const showcase = hero.querySelector(".ai-showcase");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isCarousel = slides.length > 1;
    let current = 0;
    let timer = null;
    let paused = false;

    if (isCarousel) {
        hero.setAttribute("aria-roledescription", "carousel");
        hero.setAttribute("aria-live", "polite");
        showcase?.setAttribute("role", "button");
        showcase?.setAttribute("tabindex", "0");
        showcase?.setAttribute("aria-label", "Avançar slide do portal");
    }

    const cover = document.createElement("button");
    cover.type = "button";
    cover.className = "hero-cover-card";
    cover.setAttribute("aria-label", "Avançar para o próximo destaque");
    cover.innerHTML = '<img alt=""><span></span>';
    showcase?.appendChild(cover);

    let controls = null;
    let dotsWrap = null;
    let summary = null;
    let toggleBtn = null;

    if (isCarousel) {
        controls = document.createElement("div");
        controls.className = "hero-carousel-controls";
        controls.innerHTML = `
            <div class="hero-carousel-copy" id="heroCarouselSummary"></div>
            <div class="hero-carousel-dots" role="tablist" aria-label="Destaques do portal"></div>
            <div class="hero-carousel-nav">
                <button type="button" class="hero-carousel-btn" data-hero-prev aria-label="Slide anterior"><i class="fa-solid fa-chevron-left"></i></button>
                <button type="button" class="hero-carousel-btn" data-hero-next aria-label="Proximo slide"><i class="fa-solid fa-chevron-right"></i></button>
                <button type="button" class="hero-carousel-btn hero-carousel-toggle" data-hero-toggle aria-label="Pausar carousel"><i class="fa-solid fa-pause"></i></button>
            </div>
        `;
        hero.appendChild(controls);

        dotsWrap = controls.querySelector(".hero-carousel-dots");
        summary = controls.querySelector("#heroCarouselSummary");
        toggleBtn = controls.querySelector("[data-hero-toggle]");
    }

    const dots = isCarousel ? slides.map((slide, index) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "hero-carousel-dot";
        dot.setAttribute("role", "tab");
        dot.setAttribute("aria-label", `Ir para ${slide.coverLabel}`);
        dot.addEventListener("click", () => goTo(index, true));
        dotsWrap.appendChild(dot);
        return dot;
    }) : [];

    function setLink(link, config) {
        if (!link || !config) return;
        link.href = config.href;
        link.removeAttribute("data-route");
        link.innerHTML = `${config.icon ? `<i class="fa-solid ${config.icon}"></i>` : ""}${config.label}`;
    }

    function goTo(index, userAction = false) {
        current = (index + slides.length) % slides.length;
        const slide = slides[current];
        hero.classList.add("is-changing");
        // `bg` e a arte de fundo (widescreen); `cover` e a miniatura do
        // card. Sem `bg`, o fundo cai no `cover` - que e o comportamento
        // antigo, mas estica uma imagem retrato na largura toda.
        hero.style.setProperty("--hero-bg-image", `url("${slide.bg || slide.cover}")`);
        hero.style.setProperty("--hero-accent", slide.accent);
        hero.style.setProperty("--hero-deep", slide.deep);
        hero.style.backgroundColor = slide.deep;

        if (eyebrow) eyebrow.textContent = slide.eyebrow;
        if (title) title.textContent = slide.title;
        if (copy) copy.textContent = slide.copy;
        setLink(primary, slide.primary);
        setLink(secondary, slide.secondary);
        if (dashboardTitle) dashboardTitle.textContent = slide.dashboard;
        if (assistantQuestion) assistantQuestion.textContent = slide.question;
        if (summary) summary.textContent = slide.summary;

        cover.classList.toggle("is-logo", slide.coverFit === "logo");
        const coverImg = cover.querySelector("img");
        const coverText = cover.querySelector("span");
        if (coverImg) {
            coverImg.src = slide.cover;
            coverImg.alt = slide.coverLabel;
        }
        if (coverText) coverText.textContent = slide.coverLabel;

        dots.forEach((dot, dotIndex) => {
            const active = dotIndex === current;
            dot.setAttribute("aria-current", active ? "true" : "false");
            dot.setAttribute("aria-selected", active ? "true" : "false");
        });

        window.setTimeout(() => hero.classList.remove("is-changing"), 360);
        if (userAction) restart();
    }

    function next(userAction = false) { goTo(current + 1, userAction); }
    function previous() { goTo(current - 1, true); }
    function stop() {
        window.clearInterval(timer);
        timer = null;
    }
    function start() {
        if (!isCarousel || reducedMotion || paused || timer) return;
        timer = window.setInterval(() => next(false), 5000);
    }
    function restart() {
        stop();
        start();
    }
    function syncToggle() {
        if (!toggleBtn) return;
        toggleBtn.setAttribute("aria-label", paused ? "Retomar carousel" : "Pausar carousel");
        toggleBtn.innerHTML = paused ? '<i class="fa-solid fa-play"></i>' : '<i class="fa-solid fa-pause"></i>';
    }

    controls?.querySelector("[data-hero-prev]")?.addEventListener("click", previous);
    controls?.querySelector("[data-hero-next]")?.addEventListener("click", () => next(true));
    toggleBtn?.addEventListener("click", () => {
        paused = !paused;
        if (paused) stop();
        else start();
        syncToggle();
    });
    if (isCarousel) cover.addEventListener("click", () => next(true));
    showcase?.addEventListener("click", (event) => {
        if (!isCarousel) return;
        if (event.target.closest(".assistant-search button, .hero-cover-card")) return;
        next(true);
    });
    showcase?.addEventListener("keydown", (event) => {
        if (!isCarousel) return;
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            next(true);
        }
    });
    hero.addEventListener("keydown", (event) => {
        if (event.key === "ArrowRight") next(true);
        if (event.key === "ArrowLeft") previous();
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) stop();
        else start();
    });

    goTo(0, false);
    syncToggle();
    start();
})();
