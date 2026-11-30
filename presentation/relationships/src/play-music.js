/* SourceView Relationships · Play mode soundtrack (pure: no DOM)
   Which original score suits a scope, and the order tracks rotate in. play-ui.js does the playing.
   Exposes window.PLAY_MUSIC in the page and module.exports under Node (tests/).
   To add a track: put the MP3 in music/ and add a line to TRACKS with the genres it suits:
   epic (whole Bible, testaments), law, history, wisdom, prophets, gospels, acts, letters, apocalyptic. */
(function(root){
'use strict';

const TRACKS=[
  {id:'covenant',title:'Covenant',file:'music/covenant.mp3',genres:['epic','law','history','apocalyptic']},
];

/* canonical book index → kind of writing (Genesis = 0 … Revelation = 65) */
function bookGenre(b){
  if(b<=4)return 'law';if(b<=16)return 'history';if(b<=21)return 'wisdom';if(b<=38)return 'prophets';
  if(b<=42)return 'gospels';if(b===43)return 'acts';if(b<=64)return 'letters';return 'apocalyptic';}
function genreOf(D,scope,idx){
  switch(scope.t){
    case 'all':case 'ot':case 'nt':return 'epic';
    case 'book':return bookGenre(scope.b);
    case 'story':return bookGenre(D.stories[scope.s].b);
    default:return idx&&idx.length?bookGenre(D.spans[idx[0]][2]):'epic';}}
function pickTracks(tracks,genre){if(!tracks.length)return [];
  const g=tracks.filter(t=>t.genres.includes(genre));if(g.length)return g;
  const e=tracks.filter(t=>t.genres.includes('epic'));return e.length?e:tracks.slice();}
/* choice: 'auto' (genre, rotating where it starts each run), 'off', or a track id */
function playlist(tracks,choice,genre,run){if(choice==='off')return [];
  const one=tracks.find(t=>t.id===choice);if(one)return [one];
  const p=pickTracks(tracks,genre);if(!p.length)return p;const s=((run%p.length)+p.length)%p.length;
  return p.slice(s).concat(p.slice(0,s));}

const API={TRACKS,bookGenre,genreOf,pickTracks,playlist};
if(typeof module==='object'&&module.exports)module.exports=API;else root.PLAY_MUSIC=API;
})(typeof window!=='undefined'?window:globalThis);
