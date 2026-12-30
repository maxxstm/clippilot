import { FormatWelcome } from '@/features/formats/FormatWelcome';
import { useStart } from '@/features/formats/useStart';
import { TimeCheckFlow } from '@/features/timecheck/TimeCheckFlow';

/** Erstes Öffnen: erst die Zeitrechnung (D-106), dann die Vorlage (D-073). */
export default function WelcomeScreen() {
  const { start, save } = useStart();
  if (!start.check) return <TimeCheckFlow onDone={(check) => save({ check })} onLogin={() => save({ seen: true })} />;
  return <FormatWelcome />;
}
