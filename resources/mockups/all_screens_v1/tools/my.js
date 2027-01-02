
document.addEventListener('click',e=>{ if(e.target.closest('[data-k=meetnew]')){ e.stopPropagation(); ONE.out({meetnew:'my'}); } },true);   /* 내 모임의 [모임 만들기] → 홈의 모임 만들기 */
