/// <reference types="vite/client" />
// Declara os tipos do Vite: `import "./styles.css"` (import de efeito colateral) e os demais
// recursos que o Vite resolve. O TypeScript 5.9 deixava passar um import sem declaração; o 7 recusa
// (TS2882), e o build quebra. Este arquivo é o que o template do Vite já traz por padrão.
