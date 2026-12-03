import {
  Apple,
  Bike,
  Bird,
  Brain,
  Building,
  Building2,
  CloudSun,
  Cpu,
  Droplets,
  Dumbbell,
  Factory,
  FlaskConical,
  GraduationCap,
  HardHat,
  HeartPulse,
  Landmark,
  Leaf,
  Palette,
  Salad,
  ScrollText,
  Sprout,
  Stethoscope,
  TrainFront,
  TrendingUp,
  Waves,
  Wheat,
  Zap,
  type LucideProps,
} from "lucide-react";

/** Pictogramme d'un domaine, d'après sa clé `icone` (collection MongoDB « domaines »). */
export default function IconeDomaine({ cle, ...props }: { cle: string } & LucideProps) {
  switch (cle) {
    case "sante":
      return <HeartPulse {...props} />;
    case "environnement":
      return <Leaf {...props} />;
    case "architecture":
      return <Building2 {...props} />;
    case "energie":
      return <Zap {...props} />;
    // Domaines de la liste prédéfinie (backend/app/config/domaines_proposes.json)
    case "medecine":
      return <Stethoscope {...props} />;
    case "alimentation":
      return <Apple {...props} />;
    case "nutrition":
      return <Salad {...props} />;
    case "psychologie":
      return <Brain {...props} />;
    case "sport":
      return <Dumbbell {...props} />;
    case "climat":
      return <CloudSun {...props} />;
    case "biodiversite":
      return <Bird {...props} />;
    case "ecologie":
      return <Sprout {...props} />;
    case "eau":
      return <Droplets {...props} />;
    case "oceans":
      return <Waves {...props} />;
    case "agriculture":
      return <Wheat {...props} />;
    case "urbanisme":
      return <Building {...props} />;
    case "construction":
      return <HardHat {...props} />;
    case "transport":
      return <TrainFront {...props} />;
    case "mobilite":
      return <Bike {...props} />;
    case "industrie":
      return <Factory {...props} />;
    case "technologie":
      return <Cpu {...props} />;
    case "education":
      return <GraduationCap {...props} />;
    case "sciences":
      return <FlaskConical {...props} />;
    case "culture":
      return <Palette {...props} />;
    case "histoire":
      return <ScrollText {...props} />;
    case "economie":
      return <TrendingUp {...props} />;
    default:
      return <Landmark {...props} />;
  }
}
