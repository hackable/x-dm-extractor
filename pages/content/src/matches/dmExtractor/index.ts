import type { ExtractedDM, ExtractedMessage } from './types';

console.log('X DM Extractor Content Script Loading...');

class DMExtractor {
  private observer: MutationObserver | null = null;
  private extractedThreads: Map<string, ExtractedDM> = new Map();
  private isExtracting = false;
  private scrollTimer: NodeJS.Timeout | null = null;

  constructor() {
    console.log('DMExtractor initialized');
    this.initializeMessageListener();
  }

  private initializeMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      console.log('Content script received message:', request.action);

      if (request.action === 'START_EXTRACTION') {
        this.startExtraction();
        sendResponse({ status: 'started' });
      } else if (request.action === 'STOP_EXTRACTION') {
        this.stopExtraction();
        sendResponse({ status: 'stopped' });
      } else if (request.action === 'GET_STATUS') {
        sendResponse({
          isExtracting: this.isExtracting,
          threadCount: this.extractedThreads.size,
        });
      } else if (request.action === 'PING') {
        sendResponse({ status: 'alive' });
      }
      return true;
    });
  }

  private async startExtraction() {
    if (this.isExtracting) return;

    this.isExtracting = true;
    this.extractedThreads.clear();

    // Notify background that extraction started
    chrome.runtime.sendMessage({
      action: 'EXTRACTION_STATUS',
      isExtracting: true,
    });

    console.log('Starting DM extraction from messages page...');

    // Check if we're on the main messages list or an individual conversation
    if (window.location.pathname !== '/messages' && window.location.pathname.includes('/messages/')) {
      console.log('On individual conversation page, navigating to main messages list...');
      window.location.href = 'https://x.com/messages';
      // Wait for navigation
      await this.delay(3000);
    }

    // Start clicking and extracting conversations
    await this.extractConversationsByClicking();
  }

  private stopExtraction() {
    console.log('Stopping extraction...');
    this.isExtracting = false;

    // Notify background that extraction stopped
    chrome.runtime.sendMessage({
      action: 'EXTRACTION_STATUS',
      isExtracting: false,
    });

    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }

    if (this.scrollTimer) {
      clearTimeout(this.scrollTimer);
      this.scrollTimer = null;
    }

    // Send extracted data to background
    this.sendExtractedData();
  }

  private async extractConversationsByClicking() {
    console.log('Starting conversation clicking and extraction...');

    // Get all conversation elements within the Messages timeline
    const messagesTimeline = document.querySelector('[aria-label="Timeline: Messages"]');
    if (!messagesTimeline) {
      console.log('Messages timeline not found');
      this.stopExtraction();
      return;
    }

    const conversationElements = messagesTimeline.querySelectorAll('[data-testid="conversation"]');
    console.log(`Found ${conversationElements.length} conversation elements to process in Messages timeline`);

    if (conversationElements.length === 0) {
      console.log('No conversation elements found');
      this.stopExtraction();
      return;
    }

    let processedCount = 0;

    for (const conversationElement of Array.from(conversationElements)) {
      if (!this.isExtracting) break;

      try {
        console.log(`Processing conversation ${processedCount + 1}/${conversationElements.length}`);

        // Extract conversation starter info from the conversation element before clicking
        const conversationStarter = this.extractConversationStarterFromElement(conversationElement);

        // Click the conversation to open it
        (conversationElement as HTMLElement).click();

        // Wait for the conversation to load
        await this.delay(2000);

        // Extract messages from the opened conversation
        const dmData = await this.extractMessagesFromOpenConversation(conversationStarter);

        if (dmData) {
          this.extractedThreads.set(dmData.threadId, dmData);
          console.log(`Successfully extracted conversation with ${dmData.messages.length} messages`);

          // Send status update
          this.sendStatusUpdate();
        }

        // Navigate back to messages list if we're not already there
        if (!window.location.pathname.startsWith('/messages')) {
          window.location.href = 'https://x.com/messages';
          await this.delay(2000);
        }

        processedCount++;

        // Rate limiting - wait between conversations
        await this.delay(1000);
      } catch (error) {
        console.error(`Error processing conversation ${processedCount + 1}:`, error);
      }
    }

    console.log(`Processed ${processedCount} conversations`);
    this.stopExtraction();
  }

  private extractConversationStarterFromElement(
    element: Element,
  ): { name: string; handle: string; profileUrl: string } | undefined {
    // Extract handle from avatar link
    const avatarElement = element.querySelector('a[role="link"][data-testid="DM_Conversation_Avatar"]');
    let handle: string | null = null;

    if (avatarElement) {
      const href = avatarElement.getAttribute('href') || '';
      if (href && href.startsWith('/')) {
        handle = href.split('/').filter(Boolean)[0];
        console.log('Extracted handle from conversation avatar:', handle);
      }
    }

    // Extract display name from first meaningful span
    let displayName: string | null = null;
    const spans = Array.from(element.querySelectorAll('span'));

    for (const span of spans) {
      const text = span.textContent?.trim();
      if (
        text &&
        !text.startsWith('@') &&
        text !== '·' &&
        /[A-Za-z0-9]/.test(text) &&
        !text.includes('ago') &&
        !text.includes('min') &&
        !text.includes('hour') &&
        !text.includes('day') &&
        text !== 'You'
      ) {
        displayName = text;
        console.log('Extracted display name from conversation element:', displayName);
        break;
      }
    }

    if (handle) {
      return {
        name: displayName || handle,
        handle: handle,
        profileUrl: `https://x.com/${handle}`,
      };
    }

    return undefined;
  }

  private async extractMessagesFromOpenConversation(conversationStarter?: {
    name: string;
    handle: string;
    profileUrl: string;
  }): Promise<ExtractedDM | null> {
    try {
      console.log('Extracting messages from open conversation...');

      // Wait for the conversation to fully load
      await this.waitForElement('[data-testid="DmScrollerContainer"]', 5000);

      // Get conversation info from header, passing the pre-extracted conversation starter
      const headerInfo = this.extractConversationHeader(conversationStarter);
      if (!headerInfo) {
        console.log('Could not extract conversation header info');
        return null;
      }

      // Extract all message elements
      const messageElements = document.querySelectorAll('[data-testid="messageEntry"]');
      console.log(`Found ${messageElements.length} message elements`);

      const messages: ExtractedMessage[] = [];

      for (const messageElement of Array.from(messageElements)) {
        const messageData = this.extractSingleMessage(messageElement, headerInfo.threadId);
        if (messageData) {
          messages.push(messageData);
        }
      }

      console.log(`Successfully extracted ${messages.length} messages from conversation`);

      return {
        threadId: headerInfo.threadId,
        threadUrl: headerInfo.threadUrl,
        conversationStarter: headerInfo.conversationStarter,
        messages,
        totalMessages: messages.length,
        timestamp: new Date().toISOString(),
        source: 'x_dm',
        ingestedAt: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Error extracting messages from open conversation:', error);
      return null;
    }
  }

  private async waitForElement(selector: string, timeout = 5000): Promise<Element | null> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const element = document.querySelector(selector);
      if (element) return element;
      await this.delay(100);
    }
    return null;
  }

  private extractConversationHeader(preExtractedStarter?: { name: string; handle: string; profileUrl: string }): {
    threadId: string;
    threadUrl: string;
    conversationStarter?: { name: string; handle: string; profileUrl: string };
  } | null {
    // Extract thread ID from URL
    const urlMatch = window.location.pathname.match(/\/messages\/(.+)/);
    const threadId = urlMatch ? urlMatch[1] : `thread_${Date.now()}`;

    // Use pre-extracted conversation starter if available, otherwise extract from page
    let conversationStarter: { name: string; handle: string; profileUrl: string } | undefined = preExtractedStarter;

    // If we don't have pre-extracted starter, try to extract from page as fallback
    if (!conversationStarter) {
      const avatarElement = document.querySelector(
        '[data-testid="primaryColumn"] a[role="link"][data-testid="DM_Conversation_Avatar"]',
      );
      if (avatarElement) {
        const href = avatarElement.getAttribute('href') || '';
        if (href && href.startsWith('/')) {
          const handle = href.split('/').filter(Boolean)[0];

          // Extract display name
          let displayName = handle; // Fallback to handle

          // Look for conversation header text
          const conversationHeader = document.querySelector(
            '[data-testid="primaryColumn"] h1, [data-testid="primaryColumn"] [role="heading"]',
          );
          if (conversationHeader) {
            const headerText = conversationHeader.textContent?.trim() || '';

            // Use header text if it looks like a name
            if (
              headerText &&
              !headerText.includes('Messages') &&
              !headerText.includes('keyboard') &&
              headerText.length > 1 &&
              /[A-Za-z0-9]/.test(headerText)
            ) {
              displayName = headerText;
            }
          }

          // Skip if this is the current user
          const currentUser = this.getCurrentUserInfo();
          if (handle !== currentUser.handle && handle.toLowerCase() !== currentUser.handle.toLowerCase()) {
            conversationStarter = {
              name: displayName,
              handle: handle,
              profileUrl: `https://x.com/${handle}`,
            };
            console.log('Fallback conversation starter extracted from page:', conversationStarter);
          }
        }
      }
    } else {
      console.log('Using pre-extracted conversation starter:', conversationStarter);
    }

    // Fallback: try to extract from URL path if it looks like a username
    if (!conversationStarter && urlMatch) {
      const conversationId = urlMatch[1];
      if (conversationId && !conversationId.includes('-') && conversationId.length > 0) {
        conversationStarter = {
          name: conversationId,
          handle: conversationId,
          profileUrl: `https://x.com/${conversationId}`,
        };
        console.log('Fallback conversation starter from URL:', conversationStarter);
      }
    }

    return {
      threadId,
      threadUrl: window.location.href,
      conversationStarter,
    };
  }

  private extractSingleMessage(messageElement: Element, threadId: string): ExtractedMessage | null {
    try {
      // Extract message text
      const textElement = messageElement.querySelector('[data-testid="tweetText"]');
      const messageText = textElement?.textContent?.trim() || '';

      if (!messageText) {
        return null; // Skip empty messages
      }

      // Extract timestamp
      const timeElement = messageElement.querySelector('time');
      const timestamp = timeElement?.getAttribute('datetime') || new Date().toISOString();

      // Determine if sent or received (simplified)
      const messageType = this.isSentMessage(messageElement) ? 'sent' : 'received';

      return {
        messageId: `${threadId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        threadId,
        messageText,
        timestamp,
        messageType,
      };
    } catch (error) {
      console.error('Error extracting single message:', error);
      return null;
    }
  }

  private isSentMessage(messageElement: Element): boolean {
    // Look for absence of avatar elements (sent messages often don't show your own avatar)
    const hasAvatar = messageElement.querySelector('[data-testid="DM_Conversation_Avatar"]');
    const hasProfileLink = messageElement.querySelector('a[href^="/"]');

    // If there's no avatar or profile link, it might be a sent message
    if (!hasAvatar && !hasProfileLink) {
      return true;
    }

    return false;
  }

  private getCurrentUserInfo(): { name: string; handle: string; profileUrl: string } {
    // Try to get current user info from the page
    const userMenuButton = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    if (userMenuButton) {
      const nameElement = userMenuButton.querySelector('[dir="auto"]');
      const name = nameElement?.textContent?.trim() || 'You';

      // Try to extract handle from user menu
      const handleElement = userMenuButton.querySelector('span[dir="auto"]');
      const handleText = handleElement?.textContent?.trim();
      const handle = handleText?.startsWith('@') ? handleText.substring(1) : 'you';

      return {
        name,
        handle,
        profileUrl: `https://x.com/${handle}`,
      };
    }

    // Fallback
    return {
      name: 'You',
      handle: 'you',
      profileUrl: '',
    };
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private sendExtractedData() {
    const data = Array.from(this.extractedThreads.values());
    console.log(`Sending ${data.length} extracted DMs to background...`);

    chrome.runtime.sendMessage(
      {
        action: 'DMS_EXTRACTED',
        data,
        count: data.length,
      },
      response => {
        console.log('Background response:', response);
      },
    );
  }

  private sendStatusUpdate() {
    chrome.runtime.sendMessage({
      action: 'EXTRACTION_STATUS',
      threadCount: this.extractedThreads.size,
      isExtracting: this.isExtracting,
    });
  }
}

// Initialize extractor when content script loads
console.log('Current URL:', window.location.href);
console.log('Pathname:', window.location.pathname);

if (window.location.hostname === 'x.com' || window.location.hostname === 'twitter.com') {
  console.log('On X.com/Twitter.com');
  if (window.location.pathname.includes('messages')) {
    console.log('On messages page - initializing DM Extractor');
    new DMExtractor();
  } else {
    console.log('Not on messages page, skipping initialization');
  }
} else {
  console.log('Not on X.com or Twitter.com, skipping initialization');
}
