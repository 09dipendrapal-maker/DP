/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useLabStore } from './store/useLabStore';
import { HubView } from './chambers/HubView';
import { OrbitalLab } from './chambers/OrbitalLab';
import { RutherfordLab } from './chambers/RutherfordLab';
import { GyroscopeLab } from './chambers/GyroscopeLab';
import { SymmetricalTopLab } from './chambers/SymmetricalTopLab';
import { CoriolisLab } from './chambers/CoriolisLab';
import { HarmonicChainLab } from './chambers/HarmonicChainLab';

export default function App() {
  const activeView = useLabStore((s) => s.activeView);

  if (activeView === 'hub') return <HubView />;
  if (activeView === 'orbital') return <OrbitalLab />;
  if (activeView === 'rutherford') return <RutherfordLab />;
  if (activeView === 'gyroscope') return <GyroscopeLab />;
  if (activeView === 'top') return <SymmetricalTopLab />;
  if (activeView === 'coriolis') return <CoriolisLab />;
  return <HarmonicChainLab />;
}
