import 'webextension-polyfill';

interface ExtractedMessage {
  messageId: string;
  threadId: string;
  messageText: string;
  timestamp: string;
  messageType: 'sent' | 'received';
}

interface ExtractedDM {
  threadId: string;
  threadUrl: string;
  conversationStarter?: {
    name: string;
    handle: string;
    profileUrl: string;
  };
  messages: ExtractedMessage[];
  totalMessages: number;
  timestamp: string;
  linkedinUrl?: string;
  confidence?: number;
  source: 'x_dm';
  ingestedAt: string;
}

interface EnrichmentCache {
  [query: string]: {
    linkedinUrl?: string;
    confidence: number;
    timestamp: number;
  };
}

class DMBackgroundService {
  private extractedDMs: Map<string, ExtractedDM> = new Map();
  private enrichmentCache: EnrichmentCache = {}; // Kept for future LinkedIn integration
  private isEnriching = false; // Always false until feature is implemented
  private enrichmentQueue: ExtractedDM[] = []; // Kept for future LinkedIn integration
  private isExtracting = false;

  constructor() {
    console.log('DMBackgroundService initialized');
    this.initializeListeners();
    this.loadStoredData();
  }

  private async loadStoredData() {
    try {
      const stored = await chrome.storage.local.get(['extractedDMs', 'enrichmentCache', 'lastSync']);

      if (stored.extractedDMs) {
        this.extractedDMs = new Map(Object.entries(stored.extractedDMs));
      }

      if (stored.enrichmentCache) {
        this.enrichmentCache = stored.enrichmentCache;
      }

      console.log(`Loaded ${this.extractedDMs.size} DMs from storage`);
    } catch (error) {
      console.error('Error loading stored data:', error);
    }
  }

  private initializeListeners() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      console.log('Background received message:', request.action, 'from:', sender);

      if (request.action === 'DMS_EXTRACTED') {
        this.handleExtractedDMs(request.data);
        sendResponse({ status: 'received', count: request.data.length });
      } else if (request.action === 'EXTRACTION_STATUS') {
        this.isExtracting = request.isExtracting || false;
        console.log('Extraction status updated:', this.isExtracting);
        sendResponse({ status: 'updated' });
      } else if (request.action === 'EXPORT_CSV') {
        console.log('Processing EXPORT_CSV request');
        this.exportToCSV();
        sendResponse({ status: 'exporting' });
      } else if (request.action === 'CLEAR_DATA') {
        this.clearAllData();
        sendResponse({ status: 'cleared' });
      } else if (request.action === 'GET_STATS') {
        const totalMessages = Array.from(this.extractedDMs.values()).reduce((sum, dm) => sum + dm.totalMessages, 0);
        const stats = {
          totalDMs: this.extractedDMs.size,
          totalMessages: totalMessages,
          enrichedCount: Array.from(this.extractedDMs.values()).filter(dm => dm.linkedinUrl).length,
          isExtracting: this.isExtracting,
          isEnriching: this.isEnriching,
        };
        console.log('Sending stats:', stats);
        sendResponse(stats);
      } else if (request.action === 'START_ENRICHMENT') {
        const result = this.startEnrichment();
        sendResponse(result);
      } else if (request.action === 'DEBUG_DATA') {
        console.log('=== DEBUG DATA REQUEST ===');
        console.log('ExtractedDMs Map size:', this.extractedDMs.size);
        console.log('ExtractedDMs keys:', Array.from(this.extractedDMs.keys()));
        const dms = Array.from(this.extractedDMs.values());
        sendResponse({
          status: 'debug_info',
          mapSize: this.extractedDMs.size,
          keys: Array.from(this.extractedDMs.keys()),
          dmCount: dms.length,
          hasData: dms.length > 0,
        });
      } else {
        console.log('Unknown action:', request.action);
        sendResponse({ status: 'unknown_action' });
      }
      return true;
    });

    // Handle tab updates for tracking active X.com tabs
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' && tab.url?.includes('x.com/messages')) {
        this.injectContentScriptIfNeeded(tabId);
      }
    });
  }

  private async injectContentScriptIfNeeded(tabId: number) {
    try {
      await chrome.tabs.sendMessage(tabId, { action: 'PING' });
    } catch {
      // Content script not loaded, inject it
      console.log('Injecting content script into tab', tabId);
      chrome.scripting.executeScript({
        target: { tabId },
        files: ['content/dmExtractor.iife.js'],
      });
    }
  }

  private async handleExtractedDMs(dms: ExtractedDM[]) {
    console.log(`Received ${dms.length} DMs from content script`);

    // Deduplicate and store
    let newCount = 0;
    for (const dm of dms) {
      if (!this.extractedDMs.has(dm.threadId)) {
        this.extractedDMs.set(dm.threadId, dm);
        this.enrichmentQueue.push(dm);
        newCount++;
      }
    }

    console.log(`Added ${newCount} new unique DMs`);

    // Save to storage
    await this.saveToStorage();

    // Start enrichment if enabled
    if (!this.isEnriching && this.enrichmentQueue.length > 0) {
      this.processEnrichmentQueue();
    }
  }

  private async saveToStorage() {
    try {
      const dmsObject = Object.fromEntries(this.extractedDMs);
      await chrome.storage.local.set({
        extractedDMs: dmsObject,
        enrichmentCache: this.enrichmentCache,
        lastSync: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error saving to storage:', error);
    }
  }

  private async startEnrichment() {
    console.log('LinkedIn enrichment requested - feature not yet implemented');

    // Send response indicating feature is not implemented
    // This will be caught by the popup to show a message
    return {
      status: 'not_implemented',
      message: 'LinkedIn enrichment feature is coming soon!',
    };
  }

  // LinkedIn enrichment - to be implemented
  // This method will process the enrichment queue when the feature is ready
  private async processEnrichmentQueue() {
    // Feature not yet implemented
    console.log('LinkedIn enrichment queue processing - not yet implemented');
  }

  // LinkedIn enrichment - to be implemented
  // This method will enrich individual DMs with LinkedIn profile URLs
  private async enrichDM(dm: ExtractedDM): Promise<ExtractedDM> {
    // Feature not yet implemented
    console.log('LinkedIn DM enrichment - not yet implemented');
    return dm;
  }

  // LinkedIn search - to be implemented
  // This method will perform actual LinkedIn profile searches
  private async performLinkedInSearch(
    name: string,
    handle: string,
  ): Promise<{ linkedinUrl?: string; confidence: number }> {
    // Feature not yet implemented
    // Will integrate with search API or scraping service
    console.log(`LinkedIn search for ${name} (${handle}) - not yet implemented`);
    return { confidence: 0 };
  }

  private async exportToCSV() {
    try {
      console.log('=== CSV EXPORT STARTED ===');
      const dms = Array.from(this.extractedDMs.values());

      console.log('Export CSV called. DMs available:', dms.length);
      console.log('ExtractedDMs Map size:', this.extractedDMs.size);
      console.log('ExtractedDMs keys:', Array.from(this.extractedDMs.keys()));

      if (dms.length === 0) {
        console.log('No DMs to export - checking storage...');
        const stored = await chrome.storage.local.get(['extractedDMs']);
        console.log('Storage contents:', stored);
        alert('No messages found to export. Please extract messages first.');
        return;
      }

      console.log(
        'DM data details:',
        dms.map(dm => ({
          threadId: dm.threadId,
          conversationStarter: dm.conversationStarter?.handle,
          messages: dm.messages.length,
          messagesData: dm.messages.slice(0, 2).map(m => ({ id: m.messageId, text: m.messageText.substring(0, 50) })),
        })),
      );

      console.log('=== STARTING CSV GENERATION ===');

      // Generate CSV content with one row per message
      const headers = [
        'Message ID',
        'Thread ID',
        'Thread URL',
        'Message Text',
        'Message Type',
        'Timestamp',
        'Total Messages',
        'Conversation Starter Name',
        'Conversation Starter Handle',
        'LinkedIn URL',
        'Confidence',
        'Source',
        'Ingested At',
      ];

      const rows: string[][] = [];

      // Flatten all messages from all conversations
      for (const dm of dms) {
        console.log(`Processing DM thread ${dm.threadId} with ${dm.messages.length} messages`);
        console.log(`Conversation starter:`, dm.conversationStarter);
        console.log(`Sample messages:`, dm.messages.slice(0, 2));

        if (dm.messages.length === 0) {
          console.log(`WARNING: Thread ${dm.threadId} has no messages, skipping`);
          continue;
        }

        for (const message of dm.messages) {
          const row = [
            message.messageId,
            dm.threadId,
            dm.threadUrl,
            this.escapeCSV(message.messageText),
            message.messageType,
            message.timestamp,
            dm.totalMessages.toString(),
            dm.conversationStarter?.name || '',
            dm.conversationStarter?.handle || '',
            dm.linkedinUrl || '',
            dm.confidence?.toString() || '',
            dm.source,
            dm.ingestedAt,
          ];
          console.log(`Adding row for message ${message.messageId}:`, row);
          rows.push(row);
        }
      }

      console.log(`Generated ${rows.length} CSV rows from ${dms.length} conversations`);

      if (rows.length === 0) {
        console.log('ERROR: No CSV rows generated - all threads have empty messages');
        alert(
          'No messages found in extracted conversations. The conversations may contain only media or empty content.',
        );
        return;
      }

      const csvContent = [headers.join(','), ...rows.map(row => row.join(','))].join('\n');

      console.log('CSV content generated, length:', csvContent.length);
      console.log('CSV preview (first 500 chars):', csvContent.substring(0, 500));

      if (csvContent.length === 0) {
        console.log('ERROR: CSV content is empty');
        alert('Failed to generate CSV content.');
        return;
      }

      // Create data URL for download (service workers don't support URL.createObjectURL)
      console.log('Creating data URL...');
      const dataUrl = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvContent);
      console.log('Data URL created, length:', dataUrl.length);

      const filename = `x-dms-export-${new Date().toISOString().split('T')[0]}.csv`;
      console.log('Attempting to download file:', filename);

      // Trigger download
      console.log('Calling chrome.downloads.download...');
      chrome.downloads.download(
        {
          url: dataUrl,
          filename,
          saveAs: true,
        },
        downloadId => {
          console.log('Download callback called with downloadId:', downloadId);
          console.log('chrome.runtime.lastError:', chrome.runtime.lastError);

          if (chrome.runtime.lastError) {
            console.error('Download error:', chrome.runtime.lastError);
            alert('Download failed: ' + chrome.runtime.lastError.message);
          } else if (downloadId) {
            console.log(`CSV export initiated with download ID: ${downloadId}`);
            alert('CSV export started! Check your downloads folder.');
          } else {
            console.log('Download callback called but no downloadId provided');
            alert("Download may have been blocked. Check your browser's download settings.");
          }

          console.log('Download completed successfully');
        },
      );

      // Send notification
      chrome.runtime.sendMessage({
        action: 'EXPORT_COMPLETE',
        count: dms.length,
        filename,
      });

      console.log('=== CSV EXPORT COMPLETED ===');
    } catch (error) {
      console.error('=== CSV EXPORT ERROR ===', error);
      alert('Export failed: ' + (error as Error).message);
    }
  }

  private escapeCSV(str: string): string {
    if (!str) return '';

    // Escape quotes and wrap in quotes if contains comma, newline, or quote
    if (str.includes(',') || str.includes('\n') || str.includes('"')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  private async clearAllData() {
    this.extractedDMs.clear();
    this.enrichmentCache = {};
    this.enrichmentQueue = [];

    await chrome.storage.local.remove(['extractedDMs', 'enrichmentCache', 'lastSync']);
    console.log('All data cleared');
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Initialize service
console.log('X DM Extractor Background Service loaded');
new DMBackgroundService();
