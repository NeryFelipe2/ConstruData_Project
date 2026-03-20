import { SpecialText } from "@/components/ui/special-text";

export default function Demo() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] gap-8 p-8 bg-gray-950">
      {/* Basic usage */}
      <SpecialText className="text-4xl font-bold text-white">
        Make it beautiful
      </SpecialText>

      {/* With delay */}
      <SpecialText className="text-2xl text-cyan-400" delay={0.5}>
        ConstruData BIM SABESP
      </SpecialText>

      {/* Triggered when scrolled into view */}
      <SpecialText className="text-xl text-emerald-400" inView once>
        Scroll to animate
      </SpecialText>
    </div>
  );
}
