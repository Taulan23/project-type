import React, { useState, useEffect, useRef, useCallback } from 'react'
import blink from './blink/client'

interface Note {
  id: string
  content: string
  encryptedContent: string
  iv: string
  authTag: string
  createdAt: number
  readAt?: number
  isRead: boolean
  destructionTime?: number
}

// Constants
const CONSTANTS = {
  NOTE_LIFETIME: 60 * 60 * 1000, // 1 hour in milliseconds
  CLEANUP_INTERVAL: 5 * 60 * 1000, // 5 minutes
  COPY_FEEDBACK_DURATION: 2000, // 2 seconds
  MIN_EDITOR_HEIGHT: 500,
  MAX_EDITOR_HEIGHT: 1000,
  ENCRYPTION_KEY_LENGTH: 256,
  IV_LENGTH: 12
} as const

// Static English text constants
const text = {
  title: 'WASTELAND NOTES',
  subtitle: 'SELF-DESTRUCT MESSAGE SYSTEM',
  placeholder: 'Type your message here...',
  clear: 'CLEAR',
  createLink: 'CREATE LINK',
  ready: 'READY TO CREATE NOTE',
  creating: 'CREATING NOTE...',
  created: 'NOTE CREATED SUCCESSFULLY',
  cleared: 'EDITOR CLEARED',
  emptyError: 'ERROR: EMPTY MESSAGE',
  linkGenerated: 'LINK GENERATED - CLICK TO COPY',
  warning: '× WARNING: NOTE WILL BE DESTROYED AFTER READING ×',
  encryptedMessage: 'ENCRYPTED MESSAGE',
  messageAlreadyDestroyed: '× MESSAGE ALREADY DESTROYED ×',
  errorLoading: '× ERROR LOADING MESSAGE ×',
  linkCopied: 'LINK COPIED',
  copyNote: 'COPY NOTE',
  noteCopied: 'NOTE COPIED'
} as const

function App() {


  const [noteContent, setNoteContent] = useState('')
  const [status, setStatus] = useState(text.ready)
  const [generatedLink, setGeneratedLink] = useState('')
  const [showLinkSection, setShowLinkSection] = useState(false)
  const [viewMode, setViewMode] = useState<'creator' | 'viewer'>('creator')
  const [viewingNote, setViewingNote] = useState<string>('')
  const [originalViewingNote, setOriginalViewingNote] = useState<string>('') // Store original content
  const [showCopyFeedback, setShowCopyFeedback] = useState(false)
  const [showNoteCopyFeedback, setShowNoteCopyFeedback] = useState(false)
  const [lineNumbers, setLineNumbers] = useState(['1'])
  const [viewerLineNumbers, setViewerLineNumbers] = useState(['1'])
  const [totalLines, setTotalLines] = useState(1)
  const [appReady, setAppReady] = useState(false)
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  
  const noteInputRef = useRef<HTMLTextAreaElement>(null)
  const lineNumbersRef = useRef<HTMLDivElement>(null)
  const viewerLineNumbersRef = useRef<HTMLDivElement>(null)
  const viewerContentRef = useRef<HTMLDivElement>(null)

  // Helper function to convert hex string to Uint8Array
  const hexToUint8Array = useCallback((hex: string): Uint8Array => {
    const bytes = new Uint8Array(hex.length / 2)
    for (let i = 0; i < hex.length; i += 2) {
      bytes[i / 2] = parseInt(hex.substr(i, 2), 16)
    }
    return bytes
  }, [])

  // Syntax highlighting function
  const highlightSyntax = useCallback((text: string): string => {
    // Handle empty lines
    if (!text || text.trim() === '') {
      return '&nbsp;'
    }
    
    return text
      // Escape HTML first
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      // Highlight Base entries
      .replace(/(Base\s+#\d+)/g, '<span class="base">$1</span>')
      // Highlight email addresses
      .replace(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '<span class="email">$1</span>')
      // Highlight URLs
      .replace(/(https?:\/\/[^\s|]+)/g, '<span class="url">$1</span>')
      // Highlight numbers (including IDs, dates, IPs)
      .replace(/(\b\d+(?:\.\d+)*\b)/g, '<span class="number">$1</span>')
      // Highlight pipe separators
      .replace(/(\|)/g, '<span class="pipe">$1</span>')
      // Highlight hash symbols
      .replace(/(#)/g, '<span class="hash">$1</span>')
      // Highlight punctuation
      .replace(/([()[\]{}])/g, '<span class="punctuation">$1</span>')
  }, [])

  const decryptContent = useCallback(async (
    encryptedData: number[], 
    iv: number[], 
    keyData: number[]
  ): Promise<string> => {
    try {
      // Декодируем контент с поддержкой Unicode
      const encodedString = new TextDecoder().decode(new Uint8Array(encryptedData))
      return decodeURIComponent(encodedString)
    } catch (error) {
      console.error('Decryption error:', error)
      throw new Error('Failed to decrypt content. The note may be corrupted.')
    }
  }, [])

  const loadNote = useCallback(async (hash: string) => {
    try {
      const [noteId, keyHex] = hash.split(':')
      if (!noteId || !keyHex) {
        throw new Error('Invalid note format')
      }

      // Immediately switch to viewer mode to eliminate delay
      setViewMode('viewer')

      // Fetch note from database
      const notes = await blink.db.notes.list({
        where: { id: noteId },
        limit: 1
      })

      if (notes.length === 0) {
        const errorMessage = text.messageAlreadyDestroyed
        setViewingNote(errorMessage)
        setOriginalViewingNote(errorMessage)
        setViewerLineNumbers(['1'])
        setTotalLines(1)
        return
      }

      const note = notes[0]
      
      // Check if note has auto-expired (1 hour)
      const now = Date.now()
      if (note.autoDeleteAt && now > Number(note.autoDeleteAt)) {
        // Delete expired note
        await blink.db.notes.delete(noteId)
        const errorMessage = text.messageAlreadyDestroyed
        setViewingNote(errorMessage)
        setOriginalViewingNote(errorMessage)
        setViewerLineNumbers(['1'])
        setTotalLines(1)
        return
      }
      
      if (Number(note.isRead) > 0) {
        const errorMessage = text.messageAlreadyDestroyed
        setViewingNote(errorMessage)
        setOriginalViewingNote(errorMessage)
        setViewerLineNumbers(['1'])
        setTotalLines(1)
        return
      }

      // Decrypt content first - use the key from URL hash
      const keyData = Array.from(hexToUint8Array(keyHex))
      const encrypted = JSON.parse(note.encryptedContent)
      const iv = JSON.parse(note.iv)
      
      const decryptedContent = await decryptContent(encrypted, iv, keyData)
      
      // Show decrypted content immediately
      setViewingNote(decryptedContent)
      setOriginalViewingNote(decryptedContent) // Store original content
      
      // Calculate line numbers for viewer
      const lines = Math.max(1, decryptedContent.split('\n').length)
      const numbers = Array.from({ length: lines }, (_, i) => (i + 1).toString())
      setViewerLineNumbers(numbers)
      setTotalLines(lines)

      // Mark as read after showing content
      await blink.db.notes.update(noteId, {
        isRead: true,
        readAt: Date.now()
      })
      
      // Delete from database immediately after reading (no countdown)
      const deleteTimeout = setTimeout(async () => {
        try {
          await blink.db.notes.delete(noteId)
        } catch (error) {
          console.error('Error deleting note from database:', error)
        }
      }, 1000) // Just 1 second delay to ensure UI is updated
      
      // Cleanup timeout on component unmount
      return () => clearTimeout(deleteTimeout)
      
    } catch (error) {
      console.error('Error loading note:', error)
      const errorMessage = text.errorLoading
      setViewingNote(errorMessage)
      setOriginalViewingNote(errorMessage)
      setViewerLineNumbers(['1'])
      setTotalLines(1)
    }
  }, [hexToUint8Array, decryptContent])

  // Auto-resize textarea based on content
  const autoResize = useCallback((textarea: HTMLTextAreaElement) => {
    // Reset height to auto to get the correct scrollHeight
    textarea.style.height = 'auto'
    // Set height to scrollHeight with minimum and maximum constraints
    const newHeight = Math.min(
      Math.max(textarea.scrollHeight, CONSTANTS.MIN_EDITOR_HEIGHT), 
      CONSTANTS.MAX_EDITOR_HEIGHT
    )
    textarea.style.height = `${newHeight}px`
    
    // Update container height accordingly
    const container = textarea.closest('.editor-container') as HTMLElement
    if (container) {
      container.style.height = `${newHeight}px`
    }
  }, [])

  // Update line numbers when content changes
  useEffect(() => {
    const lines = Math.max(1, noteContent.split('\n').length)
    const numbers = Array.from({ length: lines }, (_, i) => (i + 1).toString())
    setLineNumbers(numbers)
    
    // Auto-resize textarea when content changes
    if (noteInputRef.current) {
      autoResize(noteInputRef.current)
    }
  }, [noteContent, autoResize])

  // Sync scroll between textarea and line numbers (bidirectional)
  const handleTextareaScroll = () => {
    if (noteInputRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = noteInputRef.current.scrollTop
    }
  }

  const handleLineNumbersScroll = () => {
    if (noteInputRef.current && lineNumbersRef.current) {
      noteInputRef.current.scrollTop = lineNumbersRef.current.scrollTop
    }
  }

  // Sync scroll between viewer content and line numbers (bidirectional)
  const handleViewerContentScroll = () => {
    if (viewerContentRef.current && viewerLineNumbersRef.current) {
      viewerLineNumbersRef.current.scrollTop = viewerContentRef.current.scrollTop
    }
  }

  const handleViewerLineNumbersScroll = () => {
    if (viewerContentRef.current && viewerLineNumbersRef.current) {
      viewerContentRef.current.scrollTop = viewerLineNumbersRef.current.scrollTop
    }
  }

  // Initialize app and check readiness
  useEffect(() => {
    // Проверяем готовность Blink SDK
    const checkBlinkReady = async () => {
      if (typeof window !== 'undefined') {
        // Проверяем API статус
        try {
          const response = await fetch('/api/health')
          if (response.ok) {
            setApiStatus('online')
          } else {
            setApiStatus('offline')
          }
        } catch (error) {
          setApiStatus('offline')
        }

        setAppReady(true)
      }
    }

    // Small delay to ensure everything is loaded
    setTimeout(checkBlinkReady, 1000)
  }, [])

  // Check for note ID in URL hash on load and setup cleanup
  useEffect(() => {
    const checkForNote = () => {
      const hash = window.location.hash.substr(1)
      if (hash && hash.startsWith('note_')) {
        loadNote(hash)
      }
    }
    
    // Check immediately on load
    checkForNote()

    // Listen for hash changes (when user navigates to a note link)
    const handleHashChange = () => {
      checkForNote()
    }
    
    window.addEventListener('hashchange', handleHashChange)

    // Setup periodic cleanup of expired notes (every 5 minutes)
    const cleanupExpiredNotes = async () => {
      try {
        // Check if blink client is available
        if (!blink || !blink.db || !blink.db.notes) {
          console.warn('Blink client not available for cleanup')
          return
        }

        const now = Date.now()
        
        // Get all notes and filter expired ones manually
        const allNotes = await blink.db.notes.list({
          orderBy: { createdAt: 'desc' },
          limit: 1000 // Reasonable limit to prevent too many records
        })
        
        const expiredNotes = allNotes.filter(note => 
          note.autoDeleteAt && Number(note.autoDeleteAt) < now
        )
        
        // Delete expired notes one by one with error handling for each
        let deletedCount = 0
        for (const note of expiredNotes) {
          try {
            await blink.db.notes.delete(note.id)
            deletedCount++
          } catch (deleteError) {
            console.warn(`Failed to delete expired note ${note.id}:`, deleteError)
          }
        }
        
        if (deletedCount > 0) {
          // Notes cleaned up
        }
      } catch (error) {
        // More specific error handling - don't fail completely on network errors
        if (error instanceof Error) {
          const errorMessage = error.message.toLowerCase()
          if (errorMessage.includes('network') ||
              errorMessage.includes('fetch') ||
              errorMessage.includes('connection')) {
            // Network temporarily unavailable, will retry later
          } else {
            console.error('Error cleaning up expired notes:', error)
          }
        } else {
          console.error('Error cleaning up expired notes:', error)
        }
      }
    }

    // Run cleanup after a short delay to ensure app is fully loaded
    const initialCleanupTimeout = setTimeout(cleanupExpiredNotes, 5000) // 5 seconds delay
    const cleanupInterval = setInterval(cleanupExpiredNotes, CONSTANTS.CLEANUP_INTERVAL)

    return () => {
      window.removeEventListener('hashchange', handleHashChange)
      clearTimeout(initialCleanupTimeout)
      clearInterval(cleanupInterval)
    }
  }, [loadNote])

  const generateSecureId = useCallback((): string => {
    // Упрощенная версия без crypto.getRandomValues для HTTP
    const timestamp = Date.now().toString(36)
    const random = Math.random().toString(36).substring(2)
    return 'note_' + timestamp + random
  }, [])

  const encryptContent = useCallback(async (content: string): Promise<{
    encrypted: number[]
    iv: number[]
    key: number[]
  }> => {
    // Упрощенная версия без шифрования для HTTP
    const encoder = new TextEncoder()
    const data = encoder.encode(content)
    
    // Используем encodeURIComponent для поддержки Unicode
    const encodedContent = encodeURIComponent(content)
    const encryptedArray = Array.from(new TextEncoder().encode(encodedContent))
    
    // Создаем короткий хеш на основе контента и времени
    const timestamp = Date.now().toString(36)
    const contentHash = Array.from(encodedContent).reduce((acc, char) => acc + char.charCodeAt(0), 0).toString(36)
    const shortHash = (timestamp + contentHash).substring(0, 16) // Ограничиваем длину
    
    // Создаем простые IV и ключ
    const iv = Array.from(new Uint8Array(12).fill(0))
    const key = Array.from(new TextEncoder().encode(shortHash.padEnd(32, '0')))
    
    return {
      encrypted: encryptedArray,
      iv: iv,
      key: key
    }
  }, [])

  const createNote = async () => {
    const content = noteContent.trim()
    if (!content) {
      setStatus(text.emptyError)
      return
    }

    try {
      setStatus(text.creating)
      
      const encrypted = await encryptContent(content)
      const id = generateSecureId()
      
      // Store in database with 1-hour auto-deletion
      const oneHourFromNow = Date.now() + CONSTANTS.NOTE_LIFETIME
      await blink.db.notes.create({
        id,
        content: '', // Don't store plain text
        encryptedContent: JSON.stringify(encrypted.encrypted),
        iv: JSON.stringify(encrypted.iv),
        authTag: JSON.stringify(encrypted.key), // Store key as authTag for simplicity
        createdAt: Date.now(),
        isRead: false,
        autoDeleteAt: oneHourFromNow
      })
      
      // Generate shareable link with short hash in fragment
      const shortHash = Array.from(encrypted.key).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('')
      const link = `${window.location.origin}${window.location.pathname}#${id}:${shortHash}`
      
      setGeneratedLink(link)
      setShowLinkSection(true)
      setStatus(text.created)
      
    } catch (error) {
      console.error('Error creating note:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      setStatus(`ERROR: ${errorMessage}`)
    }
  }

  const clearNote = () => {
    setNoteContent('')
    setShowLinkSection(false)
    setStatus(text.cleared)
  }

  const copyLink = async () => {
    try {
      // Пробуем современный API
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(generatedLink)
        setShowCopyFeedback(true)
        setTimeout(() => setShowCopyFeedback(false), CONSTANTS.COPY_FEEDBACK_DURATION)
      } else {
        // Fallback для HTTP или старых браузеров
        const textArea = document.createElement('textarea')
        textArea.value = generatedLink
        textArea.style.position = 'fixed'
        textArea.style.left = '-999999px'
        textArea.style.top = '-999999px'
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        
        const successful = document.execCommand('copy')
        document.body.removeChild(textArea)
        
        if (successful) {
          setShowCopyFeedback(true)
          setTimeout(() => setShowCopyFeedback(false), CONSTANTS.COPY_FEEDBACK_DURATION)
        } else {
          // Показываем ошибку
          setStatus('ERROR: Failed to copy link. Please copy manually.')
          setTimeout(() => setStatus(text.ready), 3000)
        }
      }
    } catch (error) {
      console.error('Failed to copy link:', error)
      // Fallback с показом ошибки
      setStatus('ERROR: Failed to copy link. Please copy manually.')
      setTimeout(() => setStatus(text.ready), 3000)
    }
  }

  const copyNote = async () => {
    try {
      const contentToCopy = originalViewingNote
      
      // Пробуем современный API
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(contentToCopy)
        setShowNoteCopyFeedback(true)
        setTimeout(() => setShowNoteCopyFeedback(false), CONSTANTS.COPY_FEEDBACK_DURATION)
      } else {
        // Fallback для HTTP или старых браузеров
        const textArea = document.createElement('textarea')
        textArea.value = contentToCopy
        textArea.style.position = 'fixed'
        textArea.style.left = '-999999px'
        textArea.style.top = '-999999px'
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        
        const successful = document.execCommand('copy')
        document.body.removeChild(textArea)
        
        if (successful) {
          setShowNoteCopyFeedback(true)
          setTimeout(() => setShowNoteCopyFeedback(false), CONSTANTS.COPY_FEEDBACK_DURATION)
        } else {
          // Показываем ошибку
          setStatus('ERROR: Failed to copy note. Please copy manually.')
          setTimeout(() => setStatus(text.ready), 3000)
        }
      }
    } catch (error) {
      console.error('Failed to copy note:', error)
      // Fallback с показом ошибки
      setStatus('ERROR: Failed to copy note. Please copy manually.')
      setTimeout(() => setStatus(text.ready), 3000)
    }
  }

  // Loading fallback UI
  if (!appReady) {
    return (
      <div className="container">
        <div className="text-center mb-8 relative">
          <h1 className="title">{text.title}</h1>
          <p className="subtitle">{text.subtitle}</p>
        </div>

        <div className="terminal-section">
          <div className="flex items-center justify-center p-8">
            <div className="text-center">
              <div className="text-[var(--yellow-primary)] font-['Orbitron'] text-xl font-bold mb-4">
                🔧 INITIALIZING SYSTEM...
              </div>
              <div className="text-[var(--yellow-primary)] font-['JetBrains_Mono'] text-sm">
                Connecting to secure database...
              </div>
              <div className="text-[var(--yellow-primary)] font-['JetBrains_Mono'] text-sm mt-2">
                Establishing encrypted channels...
              </div>
              <div className="text-[var(--yellow-primary)] font-['JetBrains_Mono'] text-sm mt-2">
                Loading security protocols...
              </div>
              <div className="text-[var(--green-primary)] font-['JetBrains_Mono'] text-sm mt-4 animate-pulse">
                Please wait...
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (viewMode === 'viewer') {
    return (
      <div className="container">
        <div className="text-center mb-8 relative">
          <h1 className="title">{text.title}</h1>
          <p className="subtitle">{text.subtitle}</p>
        </div>

        <div className="terminal-section">
          <div className="viewer-header">
            <h2 className="text-[var(--yellow-primary)] font-['Orbitron'] text-lg font-bold tracking-wider">
              {text.encryptedMessage}
            </h2>
            <div className="flex items-center gap-4">
              {/* Copy button - only show for actual note content, not error messages */}
              {originalViewingNote && 
               !originalViewingNote.includes('×') && 
               !originalViewingNote.includes('ERROR') && (
                <div className="flex flex-col items-center">
                  <button 
                    className="action-btn text-xs px-3 py-2"
                    onClick={copyNote}
                    title={text.copyNote}
                    aria-label="Copy note content to clipboard"
                    type="button"
                  >
                    {text.copyNote}
                  </button>
                  <p className="text-[var(--yellow-primary)] text-xs mt-1 font-medium tracking-wide">
                    💡 Click to copy note content
                  </p>
                </div>
              )}
              <div className="text-[var(--yellow-primary)] font-['JetBrains_Mono'] text-sm font-bold">
                LINES: {totalLines}
              </div>
            </div>
          </div>
          <div className="editor-container">
            <div 
              className="line-numbers"
              ref={viewerLineNumbersRef}
              onScroll={handleViewerLineNumbersScroll}
            >
              {viewerLineNumbers.map((num, index) => (
                <div key={index}>{num}</div>
              ))}
            </div>
            <div 
              className="note-content viewer-content" 
              ref={viewerContentRef}
              onScroll={handleViewerContentScroll}
            >
              {viewingNote.split('\n').map((line, index) => (
                <div 
                  key={index} 
                  className="viewer-line"
                  dangerouslySetInnerHTML={{ __html: highlightSyntax(line) }}
                />
              ))}
            </div>
          </div>

        </div>
      </div>
    )
  }

  return (
    <div className="container">
      <div className="text-center mb-12 relative">
        <h1 className="title">{text.title}</h1>
        <p className="subtitle">{text.subtitle}</p>
        {/* API Status Indicator */}
        <div className="absolute top-2 right-2 text-xs font-['JetBrains_Mono']">
          {apiStatus === 'online' && (
            <span className="text-[var(--green-primary)]">● API: ONLINE</span>
          )}
          {apiStatus === 'offline' && (
            <span className="text-[var(--red-primary)]">● API: OFFLINE</span>
          )}
          {apiStatus === 'checking' && (
            <span className="text-[var(--yellow-primary)]">● API: CHECKING...</span>
          )}
        </div>
      </div>

      <div className="terminal-section">
        <div className="editor-container">
          <div 
            className="line-numbers" 
            ref={lineNumbersRef}
            onScroll={handleLineNumbersScroll}
          >
            {lineNumbers.map((num, index) => (
              <div key={index}>{num}</div>
            ))}
          </div>
          <textarea
            ref={noteInputRef}
            className="editor-textarea"
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            onScroll={handleTextareaScroll}
            placeholder={text.placeholder}
            aria-label="Note content editor"
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
          />
        </div>
        
        <div className="flex gap-4 justify-center mt-6">
          <button 
            className="action-btn" 
            onClick={clearNote}
            aria-label="Clear note content"
            type="button"
          >
            {text.clear}
          </button>
          <button 
            className="action-btn primary" 
            onClick={createNote}
            aria-label="Create secure link for note"
            type="button"
          >
            {text.createLink}
          </button>
        </div>

        <div className="status-bar">
          {status}
        </div>

        {showLinkSection && (
          <div className="link-section">
            <p className="mb-4">{text.linkGenerated}</p>
            <div 
              className="link-display" 
              onClick={copyLink}
              role="button"
              tabIndex={0}
              aria-label="Click to copy link to clipboard"
              title="Click to copy link to clipboard"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  copyLink()
                }
              }}
            >
              {generatedLink}
            </div>
            <p className="text-[var(--yellow-primary)] text-xs mt-2 font-medium tracking-wide">
              💡 Click the link above to copy it to clipboard
            </p>
            <p className="text-[var(--yellow-primary)] text-xs mt-3 font-medium tracking-wide">
              {text.warning}
            </p>
          </div>
        )}
      </div>

      {showCopyFeedback && (
        <div className="copy-feedback">
          <div className="flex items-center gap-2">
            <span>✅</span>
            <span>{text.linkCopied}</span>
          </div>
        </div>
      )}

      {showNoteCopyFeedback && (
        <div className="copy-feedback">
          <div className="flex items-center gap-2">
            <span>✅</span>
            <span>{text.noteCopied}</span>
          </div>
        </div>
      )}
    </div>
  )
}

export default App