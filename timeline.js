/* The event is over. Keep its earned trophy available in existing profiles. */
(() => {
  'use strict';
  const trophy={id:'timefigure',n:'Фигурка времени',t:'d',h:'Награда за 40 миссий «Ивента прошлого»',ev:1};
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=144;
  TimelineArt.drawFigurine(canvas.getContext('2d'),72,72,54,0);
  TRO.push(trophy);
  TROM[trophy.id]=trophy;
  TRC[trophy.id]=canvas;
  TRI[trophy.id]=canvas.toDataURL();
})();
