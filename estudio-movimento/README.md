# Estúdio Movimento

Estúdio local para pré-visualizar, narrar e exportar sete animações verticais. A base usa os primeiros 30 segundos de **Beretta (Slowed + Reverb)**, de El De Las R's. O detector usa Web Audio para decodificar o MP3 e localizar transientes em três bandas. Cortes, impactos e efeitos sonoros usam os pontos detectados.

## Abrir e exportar

No Windows, execute [Abrir-estudio.cmd](./Abrir-estudio.cmd). Para iniciar pelo terminal, rode `npm ci` e `npm start` nesta pasta, depois abra [o estúdio local](http://127.0.0.1:4317).

- Selecione uma das sete animações. O seletor **Shorts / Reels** troca a mixagem na prévia.
- Use **Shorts** ou **Reels** na seção **Exportar** para baixar uma versão do vídeo selecionado. **Baixar 14 vídeos** reúne as duas versões dos sete vídeos em um ZIP.
- A base pronta está em `exportacoes/base-musical`. Cada MP4 tem 30 s, 1080 × 1920, 60 FPS, H.264 e AAC estéreo. A versão Shorts inclui a faixa guia e os efeitos. A versão Reels inclui os efeitos sonoros.

O terminal também aceita `npm run exportar` para o lote e `npm run exportar -- 3 --reels` para a versão Reels do vídeo 3.

## Encaixar a narração

1. Grave os sete trechos, na ordem dos vídeos, em um MP3, WAV ou M4A de até 256 MB. Deixe pausas de mais de 1,8 s entre eles.
2. Use **Carregar Áudio da Minha Narração Depois**. O estúdio encontra as seis pausas internas mais longas acima de 1,8 s, divide o arquivo em sete vozes e transcreve em português. Se o áudio tiver menos de seis pausas válidas, a interface informa quantas encontrou.
3. Confira as legendas na prévia. As guias ao lado da linha do tempo indicam as áreas de títulos e legendas. A ação **Baixar Voz** salva o trecho selecionado em WAV.
4. Exporte pelo mesmo painel. Cada animação acompanha a duração do trecho com 0,8 s de respiro final, arredondado ao próximo quadro. As legendas com destaque por palavra ficam gravadas na imagem. Nos Shorts, a música desce gradualmente até 12% do volume de base enquanto houver fala e volta nas pausas. Nos Reels, a mixagem contém voz e efeitos.

As exportações narradas ficam em `exportacoes/narracao-<id>`. **Ver base** e **Ver narração** alternam os dois projetos. No terminal, `npm run exportar -- --narracao` exporta a narração ativa.

## Dependências

- Node.js 22 ou posterior, FFmpeg no PATH com `libx264` e Google Chrome ou Chromium. Use `npx playwright-core install chromium` se precisar instalar o Chromium usado na análise.
- Python 3 e `python -m pip install faster-whisper` para a etapa de narração. O modelo `small` é baixado no primeiro uso, quando ainda não estiver em cache. A separação e a transcrição rodam no computador.
- O MP3 fornecido fica em `.local/media/guia.mp3`. Em outra instalação, copie a faixa para esse caminho ou aponte `STUDIO_MUSIC` para o arquivo. `STUDIO_FFMPEG`, `STUDIO_PYTHON` e `STUDIO_CHROME` permitem informar caminhos de executáveis.
