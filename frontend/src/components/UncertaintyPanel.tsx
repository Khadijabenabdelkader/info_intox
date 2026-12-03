import Title from "./Title";
import { AlertTriangle } from "lucide-react";

export default function UncertaintyPanel({ uncertainties }: { uncertainties: string[] }) {
  return (
    <section className="border border-gold/45 bg-gold/10 p-5 sm:p-7" aria-labelledby="vault-uncertainties">
      <Title as="h2" id="vault-uncertainties" className="flex items-center gap-3 font-mono text-sm tracking-wider text-[#e6ca88] uppercase">
        <AlertTriangle size={19} aria-hidden="true" /> Ce qui reste incertain
      </Title>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-ivory">{uncertainties.map((item, i) => <li key={i}>{item}</li>)}</ul>
    </section>
  );
}

