// Shared navigation for the React page and the standalone review mockup.
export function installLegalNavigation(root) {
  const toc = root.querySelector('#legal-toc');
  const top = root.querySelector('.legal-top');
  let frame = 0, disposed = false;
  function jump(id, fromToc = false) {
    const el = document.getElementById(id);
    if (!el || !root.contains(el)) return false;
    if (fromToc && id !== 'legal-toc' && toc) toc.open = false;
    for (let n = el; n && root.contains(n); n = n.parentElement) {
      if (n.tagName === 'DETAILS') n.open = true;
    }
    const target = el.tagName === 'DETAILS' ? el.querySelector(':scope > summary') || el : el;
    cancelAnimationFrame(frame);
    // Wait for details expansion and layout, then scroll to the heading, not its body.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (disposed || !root.contains(target)) return;
        let offset = 16;
        const header = document.querySelector('header');
        if (header) {
          const s = getComputedStyle(header);
          if (s.position === 'fixed' || (s.position === 'sticky' && s.top !== 'auto')) {
            offset += header.getBoundingClientRect().height + Math.max(0, parseFloat(s.top) || 0);
          }
        }
        target.focus({preventScroll:true});
        root.style.setProperty('--legal-scroll-room','0px');
        const y = id === 'legal-page-start' ? 0 : target.getBoundingClientRect().top + window.scrollY - offset;
        // A short final chapter must also be able to align at the top.
        const maxY = document.scrollingElement.scrollHeight - window.innerHeight;
        if (y > maxY) root.style.setProperty('--legal-scroll-room',Math.ceil(y-maxY+2)+'px');
        window.scrollTo({top:Math.max(0,y),behavior:'instant'});
      });
    });
    return true;
  }
  function fromHash() {
    try { if (location.hash) jump(decodeURIComponent(location.hash.slice(1))); } catch { /* malformed hash */ }
  }
  function click(e) {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target?.closest?.('a[href^="#"]');
    if (!a || !root.contains(a)) return;
    const hash = a.getAttribute('href');
    let id; try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
    if (!jump(id, !!toc?.contains(a))) return;
    e.preventDefault();
    if (location.hash !== hash) {
      try { history.pushState(null, '', hash); } catch { location.hash = hash; }
    }
  }
  function onScroll() { if (top) top.hidden = window.scrollY <= 500; }
  root.addEventListener('click',click);
  window.addEventListener('hashchange',fromHash);
  window.addEventListener('popstate',fromHash);
  window.addEventListener('scroll',onScroll,{passive:true});
  fromHash(); onScroll();
  return () => { disposed = true; cancelAnimationFrame(frame); root.style.removeProperty('--legal-scroll-room'); root.removeEventListener('click',click); window.removeEventListener('hashchange',fromHash); window.removeEventListener('popstate',fromHash); window.removeEventListener('scroll',onScroll); };
}
