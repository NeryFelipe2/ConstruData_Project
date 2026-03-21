// ============================================================================
// OfflineIndicator — Shows "Offline" banner when network is disconnected
// Also listens for sync-complete events from service worker
// ============================================================================

import { useState, useEffect } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

export function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [pendingSync, setPendingSync] = useState(0);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      toast.success('Conexao restaurada');
      // Trigger background sync if available
      if ('serviceWorker' in navigator && 'sync' in (window as any).SyncManager?.prototype) {
        navigator.serviceWorker.ready.then(reg => {
          (reg as any).sync?.register('sync-medicoes').catch(() => {});
        });
      }
    };
    const handleOffline = () => {
      setIsOffline(true);
      toast.warning('Voce esta offline. Dados serao sincronizados quando reconectar.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Listen for sync-complete messages from SW
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data?.type === 'sync-complete') {
          setPendingSync(0);
          toast.success(`${event.data.count} medicoes sincronizadas com sucesso`);
        }
      });
    }

    // Check pending sync count from localStorage
    try {
      const queue = localStorage.getItem('construdata-pending-sync');
      if (queue) {
        const items = JSON.parse(queue);
        setPendingSync(Array.isArray(items) ? items.length : 0);
      }
    } catch { /* ignore */ }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOffline && pendingSync === 0) return null;

  return (
    <div className={`fixed bottom-4 left-4 z-50 flex items-center gap-2 px-4 py-2 rounded-xl shadow-lg border text-xs font-mono ${
      isOffline
        ? 'bg-red-50 border-red-200 text-red-700'
        : 'bg-amber-50 border-amber-200 text-amber-700'
    }`}>
      {isOffline ? (
        <>
          <WifiOff className="w-4 h-4" />
          <span>Offline — dados salvos localmente</span>
        </>
      ) : (
        <>
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Sincronizando {pendingSync} medicoes...</span>
        </>
      )}
    </div>
  );
}

export default OfflineIndicator;
