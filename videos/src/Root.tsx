import { MyComposition } from "./Composition";
import { ExplainerComposition } from "./Explainer";
import { ExplainerWideComposition } from "./ExplainerWide";
import { LogoCompositions } from "./LogoAnimation";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <MyComposition />
      <LogoCompositions />
      <ExplainerComposition />
      <ExplainerWideComposition />
    </>
  );
};
