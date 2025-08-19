import '@src/Popup.css';
import { withErrorBoundary, withSuspense } from '@extension/shared';
import { cn, ErrorDisplay, LoadingSpinner } from '@extension/ui';
import { useEffect, useState } from 'react';

interface ExtractionStats {
  totalDMs: number;
  totalMessages: number;
  enrichedCount: number;
  isExtracting: boolean;
  lastSync?: string;
}

const Popup = () => {
  const [stats, setStats] = useState<ExtractionStats>({
    totalDMs: 0,
    totalMessages: 0,
    enrichedCount: 0,
    isExtracting: false,
  });
  const [activeTab, setActiveTab] = useState<chrome.tabs.Tab | null>(null);
  const [isOnDMPage, setIsOnDMPage] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [extractionComplete, setExtractionComplete] = useState(false);
  const [config, setConfig] = useState({
    enrichmentEnabled: true,
    autoScroll: true,
    maxThreads: 100,
  });

  useEffect(() => {
    // Check current tab
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      if (tabs[0]) {
        setActiveTab(tabs[0]);
        const url = tabs[0].url || '';
        setIsOnDMPage(url.includes('x.com/messages') || url.includes('twitter.com/messages'));
      }
    });

    // Get stats and update extraction state
    const updateStats = () => {
      chrome.runtime.sendMessage({ action: 'GET_STATS' }, response => {
        if (response) {
          console.log('Stats received:', response);
          setStats(prev => ({
            ...prev,
            ...response,
            isExtracting: response.isExtracting || false,
          }));

          // Set extraction complete if we have messages and not currently extracting
          setExtractionComplete(response.totalDMs > 0 && !response.isExtracting);
          setIsEnriching(response.isEnriching || false);
        }
      });
    };

    updateStats();

    // Load config
    chrome.storage.local.get(['config'], result => {
      if (result.config) {
        setConfig(result.config);
      }
    });

    // Set up periodic updates while extracting
    const interval = setInterval(updateStats, 2000);
    return () => clearInterval(interval);
  }, []);

  const startExtraction = async () => {
    if (!activeTab?.id) return;

    console.log('Starting extraction...');
    setStats(prev => ({ ...prev, isExtracting: true }));
    setExtractionComplete(false);

    try {
      await chrome.tabs.sendMessage(activeTab.id, { action: 'START_EXTRACTION' });
    } catch (error) {
      console.error('Error starting extraction:', error);
      // Try injecting content script
      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ['content/dmExtractor.iife.js'],
      });
      // Retry
      setTimeout(() => {
        chrome.tabs.sendMessage(activeTab.id!, { action: 'START_EXTRACTION' });
      }, 100);
    }
  };

  const stopExtraction = async () => {
    if (!activeTab?.id) return;

    console.log('Stopping extraction...');
    chrome.tabs.sendMessage(activeTab.id, { action: 'STOP_EXTRACTION' });
    setStats(prev => ({ ...prev, isExtracting: false }));

    // Check if we have extracted data to enable export
    setTimeout(() => {
      chrome.runtime.sendMessage({ action: 'GET_STATS' }, response => {
        if (response && response.totalDMs > 0) {
          setExtractionComplete(true);
        }
      });
    }, 1000);
  };

  const exportToCSV = () => {
    console.log('Export CSV button clicked');
    console.log('Current stats before export:', stats);

    if (stats.totalDMs === 0) {
      alert('No conversations found to export. Please extract messages first.');
      return;
    }

    chrome.runtime.sendMessage({ action: 'EXPORT_CSV' }, response => {
      console.log('Export CSV response:', response);
      if (chrome.runtime.lastError) {
        console.error('Export CSV error:', chrome.runtime.lastError);
        alert('Export failed: ' + chrome.runtime.lastError.message);
      } else if (response?.status === 'exporting') {
        console.log('Export initiated successfully');
      }
    });
  };

  const startEnrichment = () => {
    console.log('LinkedIn enrichment button clicked');
    chrome.runtime.sendMessage({ action: 'START_ENRICHMENT' }, response => {
      console.log('Enrichment response:', response);
      if (chrome.runtime.lastError) {
        console.error('Enrichment error:', chrome.runtime.lastError);
      } else if (response?.status === 'not_implemented') {
        // Show alert for not yet implemented feature
        alert(
          'LinkedIn Enrichment Feature\n\nThis feature is coming soon! It will automatically search for LinkedIn profiles of your conversation partners.',
        );
      }
      // Don't set isEnriching since the feature isn't implemented
      setIsEnriching(false);
    });
  };

  const clearData = () => {
    if (confirm('Are you sure you want to clear all extracted DM data?')) {
      chrome.runtime.sendMessage({ action: 'CLEAR_DATA' });
      setStats({
        totalDMs: 0,
        totalMessages: 0,
        enrichedCount: 0,
        isExtracting: false,
      });
      setExtractionComplete(false);
      setIsEnriching(false);
    }
  };

  const debugData = () => {
    console.log('Debug button clicked');
    chrome.runtime.sendMessage({ action: 'DEBUG_DATA' }, response => {
      console.log('Debug response:', response);
      alert(
        `Debug Info:\nMap Size: ${response?.mapSize}\nDM Count: ${response?.dmCount}\nHas Data: ${response?.hasData}\nKeys: ${response?.keys?.join(', ')}`,
      );
    });
  };

  const openDMPage = () => {
    chrome.tabs.create({ url: 'https://x.com/messages' });
  };

  const saveConfig = () => {
    chrome.storage.local.set({ config });
  };

  return (
    <div className="min-h-[600px] w-[500px] bg-white">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-500 to-blue-600 p-4 text-white">
        <h1 className="text-xl font-bold">X DM Extractor</h1>
        <p className="mt-1 text-sm opacity-90">Extract and enrich your X DMs</p>
      </div>

      {/* Stats */}
      <div className="border-b p-4">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <p className="text-xs text-gray-500">Conversations</p>
            <p className="text-xl font-bold">{stats.totalDMs}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Messages</p>
            <p className="text-xl font-bold">{stats.totalMessages || 0}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Enriched</p>
            <p className="text-xl font-bold">{stats.enrichedCount}</p>
          </div>
        </div>
        {stats.lastSync && (
          <p className="mt-2 text-xs text-gray-500">Last sync: {new Date(stats.lastSync).toLocaleString()}</p>
        )}
      </div>

      {/* Main Controls */}
      <div className="space-y-3 p-4">
        {!isOnDMPage ? (
          <div className="rounded border border-yellow-200 bg-yellow-50 p-3">
            <p className="text-sm text-yellow-800">You need to be on X.com messages page to extract DMs</p>
            <button
              onClick={openDMPage}
              className="mt-2 w-full rounded bg-yellow-500 px-4 py-2 text-white hover:bg-yellow-600">
              Open X Messages
            </button>
          </div>
        ) : (
          <>
            {stats.isExtracting ? (
              <button
                onClick={stopExtraction}
                className="flex w-full items-center justify-center rounded bg-red-500 px-4 py-2 text-white hover:bg-red-600">
                <span className="mr-2">⏹</span> Stop Extraction
              </button>
            ) : (
              <button
                onClick={startExtraction}
                disabled={isEnriching}
                className={cn(
                  'flex w-full items-center justify-center rounded px-4 py-2',
                  isEnriching
                    ? 'cursor-not-allowed bg-gray-400 text-gray-200'
                    : 'bg-blue-500 text-white hover:bg-blue-600',
                )}>
                <span className="mr-2">▶</span> Start Extraction
              </button>
            )}
          </>
        )}

        <button
          onClick={exportToCSV}
          disabled={!extractionComplete || stats.isExtracting || stats.totalDMs === 0}
          className={cn(
            'flex w-full items-center justify-center rounded px-4 py-2',
            extractionComplete && !stats.isExtracting && stats.totalDMs > 0
              ? 'bg-green-500 text-white hover:bg-green-600'
              : 'cursor-not-allowed bg-gray-200 text-gray-400',
          )}>
          <span className="mr-2">📥</span> Export to CSV
          {stats.isExtracting && <span className="ml-2 text-xs">(Wait for extraction)</span>}
        </button>

        <button
          onClick={startEnrichment}
          disabled={!extractionComplete || stats.isExtracting || stats.totalDMs === 0 || isEnriching}
          className={cn(
            'flex w-full items-center justify-center rounded px-4 py-2',
            extractionComplete && !stats.isExtracting && stats.totalDMs > 0 && !isEnriching
              ? 'bg-purple-500 text-white hover:bg-purple-600'
              : 'cursor-not-allowed bg-gray-200 text-gray-400',
          )}>
          <span className="mr-2">🔍</span>
          LinkedIn Enrichment (Coming Soon)
          {stats.isExtracting && <span className="ml-2 text-xs">(Wait for extraction)</span>}
        </button>
      </div>

      {/* Settings */}
      <div className="border-t p-4">
        <h3 className="mb-3 font-semibold">Settings</h3>
        <div className="space-y-2">
          <label className="flex items-center justify-between">
            <span className="text-sm">Enable Enrichment</span>
            <input
              type="checkbox"
              checked={config.enrichmentEnabled}
              onChange={e => setConfig({ ...config, enrichmentEnabled: e.target.checked })}
              className="rounded"
            />
          </label>
          <label className="flex items-center justify-between">
            <span className="text-sm">Auto-scroll</span>
            <input
              type="checkbox"
              checked={config.autoScroll}
              onChange={e => setConfig({ ...config, autoScroll: e.target.checked })}
              className="rounded"
            />
          </label>
          <label className="flex items-center justify-between">
            <span className="text-sm">Max threads</span>
            <input
              type="number"
              value={config.maxThreads}
              onChange={e => setConfig({ ...config, maxThreads: parseInt(e.target.value) || 100 })}
              className="w-20 rounded border px-2 py-1"
            />
          </label>
          <button
            onClick={saveConfig}
            className="w-full rounded bg-gray-500 px-3 py-1 text-sm text-white hover:bg-gray-600">
            Save Settings
          </button>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="space-y-2 border-t bg-gray-50 p-4">
        <button
          onClick={debugData}
          className="w-full rounded bg-blue-200 px-4 py-2 text-sm text-blue-700 hover:bg-blue-300">
          Debug Data (Check Console)
        </button>
        <button
          onClick={clearData}
          className="w-full rounded bg-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-300">
          Clear All Data
        </button>
      </div>
    </div>
  );
};

export default withErrorBoundary(withSuspense(Popup, <LoadingSpinner />), ErrorDisplay);
