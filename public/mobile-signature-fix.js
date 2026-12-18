(function () {
  function isSignatureCanvas(target) {
    return target instanceof Element && Boolean(target.closest('app-signature-pad canvas'));
  }

  function preventSignatureScroll(event) {
    if (isSignatureCanvas(event.target) && event.cancelable) {
      event.preventDefault();
    }
  }

  document.addEventListener('touchmove', preventSignatureScroll, { passive: false, capture: true });
}());
