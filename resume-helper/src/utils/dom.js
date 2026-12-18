// Let site click handlers run, while suppressing a button's native form submission.
export function clickWithoutSubmit(element) {
  const document = element.ownerDocument;
  const control = element.closest('button,input[type="submit"],input[type="image"]');
  const preventDefault = event => { if (control?.type === 'submit' || control?.type === 'image') event.preventDefault(); };
  const preventSubmit = event => {event.preventDefault();event.stopImmediatePropagation();};
  element.addEventListener('click',preventDefault,{capture:true});
  document.addEventListener('submit',preventSubmit,{capture:true});
  try {element.click();}
  finally {element.removeEventListener('click',preventDefault,{capture:true});document.removeEventListener('submit',preventSubmit,{capture:true});}
}
