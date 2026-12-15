// How a person wants the site to look: the theme, light or dark, the second colour, the size of the text, the corners and the headings.
// Kept on the device (localStorage „look“) and, for a signed-in person, in their account's own data, so it follows them to the next device.
// The colours themselves are in app/globals.css, part 1.

export const PAPERS = [
  ["salmon", "ვარდისფერი"], ["cream", "კრემისფერი"], ["white", "თეთრი"],
  ["grey", "ნაცრისფერი"], ["blue", "ლურჯი"], ["teal", "ფირუზისფერი"],
  ["green", "მწვანე"], ["violet", "იისფერი"], ["wine", "შინდისფერი"],
  ["brick", "აგურისფერი"], ["sharp", "შავ-თეთრი"], ["own", "საკუთარი"],
] as const;
export const INKS = [
  ["green", "მწვანე"], ["teal", "ფირუზისფერი"], ["blue", "ლურჯი"], ["violet", "იისფერი"],
  ["wine", "შინდისფერი"], ["brick", "აგურისფერი"], ["own", "საკუთარი"],
] as const;

export type Look = {
  mode: "light" | "dark" | "system"; paper: string; ink: string;   // ink „theme“ = the theme's own second colour
  size: "m" | "l" | "xl"; round: boolean; bold: boolean;
  hue: number; power: number; inkHue: number;                      // the person's own theme and own second colour
  at: number;                                                      // when it was last changed: the newer of device and account is kept
};
export const PLAIN: Look = { mode: "system", paper: "salmon", ink: "theme", size: "m", round: false, bold: false, hue: 330, power: 1, inkHue: 60, at: 0 };

// Runs in <head> before anything is painted, so the chosen look never flashes. It leaves window.__look(look) for the panel.
// The two old keys („theme“, „paper“) are what people chose before 16.12.2026.
export const lookInit = `(function(){
var d=document.documentElement,s=d.dataset,q=matchMedia("(prefers-color-scheme:dark)");
function put(k,v,plain){if(!v||v===plain)delete s[k];else s[k]=v===true?"1":String(v)}
function num(v,plain,max){v=Number(v);return v>=0&&v<=max?v:plain}
function look(l){window.__lookNow=l=l||{};
put("theme",l.mode==="dark"||(l.mode!=="light"&&q.matches)?"dark":"light");
put("paper",l.paper,"salmon");put("ink",l.ink,"theme");put("size",l.size,"m");put("round",l.round);put("bold",l.bold);
d.style.setProperty("--own-h",num(l.hue,330,360));d.style.setProperty("--own-c",num(l.power,1,1.5));d.style.setProperty("--own-a",num(l.inkHue,60,360))}
window.__look=look;q.addEventListener("change",function(){look(window.__lookNow)});
try{look(JSON.parse(localStorage.getItem("look"))||{mode:localStorage.getItem("theme"),paper:localStorage.getItem("paper")})}catch(e){look()}
})()`;
