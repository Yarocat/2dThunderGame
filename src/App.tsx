/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  AmmoLoadout,
  BattleSummary,
  CamoId,
  DEFAULT_AMMO_LOADOUT,
  GameMode,
  PlayerProfile,
  ScreenMode,
  TankId,
} from './game/types';
import { LoginScreen } from './components/LoginScreen';
import { HangarView } from './components/HangarView';
import { BattleView } from './components/BattleView';
import { tankAudio } from './game/audio';

const STORAGE_PLAYER_KEY = 't26_player_id';

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('login');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [gameMode, setGameMode] = useState<GameMode>('training');
  const [ammoLoadout, setAmmoLoadout] = useState<AmmoLoadout>(DEFAULT_AMMO_LOADOUT);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Restore last active nickname profile from SQLite on boot
  useEffect(() => {
    const savedId = localStorage.getItem(STORAGE_PLAYER_KEY);
    if (!savedId) return;
    fetch(`/api/player/${encodeURIComponent(savedId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.profile) {
          setProfile(data.profile);
          setScreen('hangar');
        }
      })
      .catch(() => {
        // Ignore silent restore failure
      });
  }, []);

  const handleLogin = async (nickname: string) => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось загрузить профиль.');
      }
      setProfile(data.profile);
      localStorage.setItem(STORAGE_PLAYER_KEY, String(data.profile.id));
      setScreen('hangar');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Ошибка подключения к серверу.');
    } finally {
      setLoading(false);
    }
  };

  const activeTankId: TankId = profile?.selectedTank === 'bt5' ? 'bt5' : 't26';

  const handleSelectTank = async (tankId: TankId) => {
    if (!profile || profile.selectedTank === tankId) return;
    setActionBusy(true);
    setActionError(null);
    tankAudio.playUiClick();
    try {
      const res = await fetch(`/api/player/${profile.id}/select-tank`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tankId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось выбрать машину.');
      setProfile(data.profile);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ошибка переключения техники.');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePurchaseUpgrade = async (slot: 'turret' | 'engine' | 'chassis', tankId?: TankId) => {
    if (!profile) return;
    setActionBusy(true);
    setActionError(null);
    tankAudio.playUiClick();
    try {
      const res = await fetch(`/api/player/${profile.id}/upgrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tankId: tankId || activeTankId, slot }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось улучшить модуль.');
      setProfile(data.profile);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ошибка покупки модуля.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSelectCamo = async (camo: CamoId) => {
    if (!profile) return;
    setActionBusy(true);
    setActionError(null);
    tankAudio.playUiClick();
    try {
      const res = await fetch(`/api/player/${profile.id}/camo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tankId: activeTankId, camo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось применить камуфляж.');
      setProfile(data.profile);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ошибка смены камуфляжа.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_PLAYER_KEY);
    setProfile(null);
    setActionError(null);
    setScreen('login');
  };

  const handleExitBattle = (_summary: BattleSummary | null, updatedProfile?: PlayerProfile | null) => {
    if (updatedProfile) {
      setProfile(updatedProfile);
    } else if (profile) {
      // Refresh profile from SQLite to guarantee latest XP/silver
      fetch(`/api/player/${profile.id}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.profile) setProfile(d.profile);
        })
        .catch(() => {});
    }
    setScreen('hangar');
  };

  if (screen === 'login' || !profile) {
    return <LoginScreen onLogin={handleLogin} loading={loading} error={authError} />;
  }

  if (screen === 'battle') {
    return (
      <BattleView
        profile={profile}
        mode={gameMode}
        ammoLoadout={ammoLoadout}
        onExit={handleExitBattle}
      />
    );
  }

  return (
    <HangarView
      profile={profile}
      gameMode={gameMode}
      ammoLoadout={ammoLoadout}
      onChangeAmmoLoadout={setAmmoLoadout}
      onChangeMode={setGameMode}
      onStartBattle={() => {
        setActionError(null);
        setScreen('battle');
      }}
      onPurchaseUpgrade={handlePurchaseUpgrade}
      onSelectCamo={handleSelectCamo}
      onSelectTank={handleSelectTank}
      onLogout={handleLogout}
      actionError={actionError}
      actionBusy={actionBusy}
    />
  );
}
