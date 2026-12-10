const createDisplayTextFitter = (contentEl, getSettings) => {
  let fitTimer = null;

  const setFitScale = (nextScale, isCortina) => {
    if (!contentEl) {
      return;
    }
    contentEl.style.setProperty(
      isCortina ? "--display-fit-scale-cortina" : "--display-fit-scale-normal",
      nextScale.toFixed(3),
    );
  };

  const fittedTextFields = [
    [contentEl.querySelector(".display-title"), 2],
    [contentEl.querySelector(".display-artist"), 2],
    [contentEl.querySelector(".display-singer"), 2],
    [contentEl.querySelector(".display-next-hint"), 2],
    [contentEl.querySelector(".display-next"), 3],
  ];

  const fieldTextFits = (element, lineLimit, scale) => {
    const width = element.clientWidth;
    if (width <= 0) {
      return true;
    }
    const probe = element.cloneNode(true);
    probe.removeAttribute("id");
    probe.style.setProperty("--display-field-fit-scale", scale.toFixed(4));
    probe.style.position = "fixed";
    probe.style.inset = "0 auto auto -100000px";
    probe.style.width = `${width}px`;
    probe.style.maxWidth = "none";
    probe.style.height = "auto";
    probe.style.maxHeight = "none";
    probe.style.overflow = "visible";
    probe.style.display = "block";
    probe.style.webkitLineClamp = "unset";
    probe.style.visibility = "hidden";
    probe.style.pointerEvents = "none";
    contentEl.appendChild(probe);
    const styles = window.getComputedStyle(probe);
    const lineHeight = Number.parseFloat(styles.lineHeight);
    const fits = Number.isFinite(lineHeight) && probe.scrollHeight <= lineHeight * lineLimit + 1;
    probe.remove();
    return fits;
  };

  const applyPerFieldTextFit = (autoFitText) => {
    fittedTextFields.forEach(([element, lineLimit]) => {
      if (!element) {
        return;
      }
      element.style.setProperty("--display-field-fit-scale", "1");
      if (!autoFitText || !element.textContent?.trim()) {
        return;
      }
      const compactMinScale = 0.72;
      let targetLines = lineLimit;
      for (let lines = 1; lines < lineLimit; lines += 1) {
        if (fieldTextFits(element, lines, compactMinScale)) {
          targetLines = lines;
          break;
        }
      }
      if (fieldTextFits(element, targetLines, 1)) {
        return;
      }
      let low = 0.5;
      let high = 1;
      if (!fieldTextFits(element, targetLines, low)) {
        element.style.setProperty("--display-field-fit-scale", low.toFixed(4));
        return;
      }
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const candidate = (low + high) / 2;
        if (fieldTextFits(element, targetLines, candidate)) {
          low = candidate;
        } else {
          high = candidate;
        }
      }
      element.style.setProperty("--display-field-fit-scale", low.toFixed(4));
    });
  };

  const applyDisplayTextFit = () => {
    if (!contentEl) {
      return;
    }
    const { isCortina, autoFitText } = getSettings();
    const minScale = isCortina ? 0.68 : 0.72;
    setFitScale(1, isCortina);
    applyPerFieldTextFit(autoFitText);
    let nextScale = 1;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      if (contentEl.scrollHeight <= contentEl.clientHeight + 2) {
        break;
      }
      nextScale = Math.max(minScale, nextScale - 0.04);
      setFitScale(nextScale, isCortina);
      if (nextScale <= minScale + 0.0001) {
        break;
      }
    }
  };

  const scheduleDisplayTextFit = () => {
    if (fitTimer) {
      window.cancelAnimationFrame(fitTimer);
    }
    fitTimer = window.requestAnimationFrame(() => {
      fitTimer = window.requestAnimationFrame(() => {
        fitTimer = null;
        applyDisplayTextFit();
      });
    });
  };
  return scheduleDisplayTextFit;
};
