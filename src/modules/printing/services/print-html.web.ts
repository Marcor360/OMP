const FRAME_ID = 'omp-print-frame';

/** Imprime el documento desde un marco oculto y aislado, sin ejecutar código en él. */
export const printHtml = (html: string): Promise<void> => new Promise((resolve) => {
  document.getElementById(FRAME_ID)?.remove();

  const frame = document.createElement('iframe');
  frame.id = FRAME_ID;
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    resolve();
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
});
