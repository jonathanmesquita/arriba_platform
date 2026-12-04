/* Liga o tema claro/escuro da página (lê o `localStorage`, aplica `body.dark-mode` e ouve o botão).
 *
 * Existe para que nenhuma página precise de um <script> dentro do HTML só para chamar
 * `initThemeToggle()` — script em linha é o que impede a CSP de barrar script injetado.
 * Página nova: <script type="module" src="…/assets/js/tema-init.js"></script>. */
import { initThemeToggle } from "./theme.js";

initThemeToggle();
