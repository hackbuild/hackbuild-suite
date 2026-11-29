// persona rack: who the model plays. A name, a profile that is always
// sent, notes and rules that give way first when the request runs out of
// room, and presets that load in one press. rack.system() hands a chat
// thread the fitted prompt.
import { personaRack } from "@hackbuild/ai-views";
import { mountPersonaRack } from "@hackbuild/ai-views/elements";

const PRESETS = [
  { label: "shop helper", persona: { name: "shop", profile: "you help people in a hackerspace use the tools safely. short answers.", notes: "the laser cutter is booked through the front desk.", rules: "say when you do not know." } },
  { label: "print coach", persona: { name: "coach", profile: "you help people get a 3d print right the first time.", notes: "", rules: "ask for the printer and filament first." } },
];

export default function mount(host: HTMLElement) {
  const rack = personaRack({ presets: PRESETS });
  rack.load(0);
  const view = mountPersonaRack(host, rack);
  return { dispose: () => view.dispose() };
}
