export const resetModalCardPosition = (modal: HTMLElement) => {
  const card = modal.querySelector<HTMLElement>(".modal-card");
  if (!card) {
    return;
  }
  card.style.removeProperty("position");
  card.style.removeProperty("left");
  card.style.removeProperty("top");
  card.style.removeProperty("transform");
  card.style.removeProperty("margin");
  card.style.removeProperty("width");
  card.style.removeProperty("max-width");
};

export const attachModalDrag = (
  modal: HTMLElement | null,
  canDrag: () => boolean,
) => {
  if (!modal) {
    return;
  }
  const card = modal.querySelector<HTMLElement>(".modal-card");
  const header = modal.querySelector<HTMLElement>(".modal-header");
  if (!card || !header) {
    return;
  }
  let isDragging = false;
  let offsetX = 0;
  let offsetY = 0;
  const onMouseMove = (event: MouseEvent) => {
    if (!isDragging) {
      return;
    }
    const maxLeft = window.innerWidth - card.offsetWidth - 8;
    const maxTop = window.innerHeight - card.offsetHeight - 8;
    const nextLeft = Math.min(Math.max(event.clientX - offsetX, 8), maxLeft);
    const nextTop = Math.min(Math.max(event.clientY - offsetY, 8), maxTop);
    card.style.left = `${nextLeft}px`;
    card.style.top = `${nextTop}px`;
  };
  const onMouseUp = () => {
    if (!isDragging) {
      return;
    }
    isDragging = false;
    document.body.style.userSelect = "";
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
  };
  header.addEventListener("mousedown", (event) => {
    if (event.button !== 0 || !canDrag()) {
      return;
    }
    const target = event.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest("input") ||
      target.closest("select") ||
      target.closest(".waveform")
    ) {
      return;
    }
    const rect = card.getBoundingClientRect();
    isDragging = true;
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;
    card.style.position = "fixed";
    card.style.left = `${rect.left}px`;
    card.style.top = `${rect.top}px`;
    card.style.width = `${rect.width}px`;
    card.style.maxWidth = "none";
    card.style.transform = "none";
    card.style.margin = "0";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  });
};
