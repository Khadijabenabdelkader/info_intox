import { surtitreBase } from "../styles";

export default function Avis({ texte }: { texte: string }) {
  return (
    <div className="my-16 max-w-xl border-t border-vermillon pt-6" role="alert">
      <p className={`${surtitreBase} text-vermillon`}>Avis aux visiteurs</p>
      <p className="mt-[0.8rem] font-serif text-avis">{texte}</p>
    </div>
  );
}
