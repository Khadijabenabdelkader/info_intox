import Title from "./Title";
import { useState } from "react";
import { Moon, Sun } from "lucide-react";

export default function FacadeJourNuit() {
  const [nuit, setNuit] = useState(false);

  return (
    <section aria-labelledby="fonctionnement-facade" className="overflow-hidden border border-trait bg-onyx/80">
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
        <Title as="h2" id="fonctionnement-facade" className="font-serif text-3xl text-os">Comment la façade respire</Title>
        <div role="group" aria-label="Moment de la journée" className="inline-flex border border-trait p-1">
          {[{ label: "Jour", icon: Sun, mode: false }, { label: "Nuit", icon: Moon, mode: true }].map(({ label, icon: Icon, mode }) => (
            <button key={label} type="button" aria-pressed={nuit === mode} onClick={() => setNuit(mode)}
              className={`inline-flex cursor-pointer items-center gap-2 px-4 py-2 text-sm focus-visible:outline focus-visible:outline-cyan ${nuit === mode ? "bg-laiton-clair text-onyx" : "text-os-2 hover:text-os"}`}>
              <Icon size={16} aria-hidden="true" />{label}
            </button>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className={`relative grid min-h-48 place-items-center overflow-hidden border-y border-trait p-9 ${nuit ? "bg-[#091a2b]" : "bg-[#261d19]"}`}>
        <div className={`absolute top-5 right-8 size-10 rounded-full ${nuit ? "bg-[#a8dbed] shadow-[0_0_45px_#335b82]" : "bg-[#f5c176] shadow-[0_0_60px_#d18a42]"}`} />
        <div className="relative grid w-full max-w-56 grid-cols-3 gap-2 border border-os-3 bg-onyx p-3 shadow-xl">
          {["a", "b", "c", "d", "e", "f"].map((volet) => (
            <div key={volet} className={`h-8 border transition-[background,transform] motion-reduce:transition-none ${nuit ? "scale-y-50 border-cyan/60 bg-cyan/25" : "border-laiton/60 bg-[repeating-linear-gradient(0deg,#594329_0px,#594329_3px,#242019_4px,#242019_7px)]"}`} />
          ))}
        </div>
      </div>
      <p aria-live="polite" className="px-5 py-4 text-os-2 sm:px-7">
        {nuit ? "Les panneaux s’ouvrent et laissent circuler l’air frais." : "Les panneaux se ferment et projettent de l’ombre sur les fenêtres."}
      </p>
    </section>
  );
}

