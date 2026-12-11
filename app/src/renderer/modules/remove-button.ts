export const setRemoveButtonIcon = (button: HTMLButtonElement, label: string) => {
  button.classList.add("remove-icon-button");
  button.replaceChildren();
  button.title = label;
  button.setAttribute("aria-label", label);
};
