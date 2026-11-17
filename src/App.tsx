import { useState, useEffect } from 'react'
import './App.css'
import BibleData from './data/bible.json'

interface Book {
  id: string
  name: string
  chapters: number
}

interface Verse {
  verse: number
  text: string
}

interface Chapter {
  [key: string]: Verse[]
}

export function App() {
  const [books] = useState<Book[]>(BibleData.books)
  const [selectedBook, setSelectedBook] = useState<string | null>(null)
  const [selectedChapter, setSelectedChapter] = useState<number>(1)
  const [activeTab, setActiveTab] = useState<'books' | 'search' | 'favorites'>('books')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [favorites, setFavorites] = useState<string[]>(() => {
    const saved = localStorage.getItem('bibleFavorites')
    return saved ? JSON.parse(saved) : []
  })
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('bibleDarkMode')
    return saved ? JSON.parse(saved) : false
  })
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null)
  const [showInstallBtn, setShowInstallBtn] = useState(false)

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e)
      setShowInstallBtn(true)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  useEffect(() => {
    if (darkMode) {
      document.body.classList.add('dark-mode')
    } else {
      document.body.classList.remove('dark-mode')
    }
    localStorage.setItem('bibleDarkMode', JSON.stringify(darkMode))
  }, [darkMode])

  useEffect(() => {
    localStorage.setItem('bibleFavorites', JSON.stringify(favorites))
  }, [favorites])

  const currentBook = books.find(b => b.id === selectedBook)
  const currentBookData = selectedBook ? (BibleData.bible as any)[selectedBook] : null
  const currentChapterVerses = currentBookData ? currentBookData[selectedChapter] || [] : []

  const handleSearch = () => {
    if (!searchQuery.trim()) {
      setSearchResults([])
      return
    }

    const query = searchQuery.toLowerCase()
    const results: any[] = []

    Object.entries(BibleData.bible).forEach(([bookId, chapters]: [string, any]) => {
      const book = books.find(b => b.id === bookId)
      Object.entries(chapters).forEach(([chapterNum, verses]: [string, any]) => {
        const chapter = parseInt(chapterNum)
        verses.forEach((verse: Verse) => {
          if (verse.text.toLowerCase().includes(query)) {
            results.push({
              bookId,
              bookName: book?.name,
              chapter,
              verse: verse.verse,
              text: verse.text
            })
          }
        })
      })
    })

    setSearchResults(results.slice(0, 50))
  }

  const toggleFavorite = (verseId: string) => {
    setFavorites(prev =>
      prev.includes(verseId)
        ? prev.filter(id => id !== verseId)
        : [...prev, verseId]
    )
  }

  const getVerseId = (bookId: string, chapter: number, verse: number) => {
    return `${bookId}:${chapter}:${verse}`
  }

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        setShowInstallBtn(false)
      }
      setDeferredPrompt(null)
    }
  }

  const goToVerse = (bookId: string, chapter: number, verse: number) => {
    setSelectedBook(bookId)
    setSelectedChapter(chapter)
    setActiveTab('books')
  }

  return (
    <div className="bible-app">
      <header className="app-header">
        <h1>📖 Bijbel App</h1>
        <div className="header-buttons">
          {showInstallBtn && (
            <button onClick={handleInstall} className="install-btn">
              ⬇️ Installeren
            </button>
          )}
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="theme-btn"
            title={darkMode ? 'Licht thema' : 'Donker thema'}
          >
            {darkMode ? '☀️' : '🌙'}
          </button>
        </div>
      </header>

      <div className="app-container">
        <div className="tabs">
          <button
            className={`tab-btn ${activeTab === 'books' ? 'active' : ''}`}
            onClick={() => setActiveTab('books')}
          >
            Boeken
          </button>
          <button
            className={`tab-btn ${activeTab === 'search' ? 'active' : ''}`}
            onClick={() => setActiveTab('search')}
          >
            🔍 Zoeken
          </button>
          <button
            className={`tab-btn ${activeTab === 'favorites' ? 'active' : ''}`}
            onClick={() => setActiveTab('favorites')}
          >
            ⭐ Favorieten ({favorites.length})
          </button>
        </div>

        {activeTab === 'books' && !selectedBook && (
          <div className="books-grid">
            {books.map(book => (
              <div
                key={book.id}
                className="book-card"
                onClick={() => setSelectedBook(book.id)}
              >
                <h3>{book.name}</h3>
                <p>{book.chapters} hoofdstukken</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'books' && selectedBook && (
          <div className="bible-viewer">
            <button className="back-btn" onClick={() => setSelectedBook(null)}>
              ← Terug naar Boeken
            </button>

            <h2>{currentBook?.name}</h2>

            <div className="chapter-selector">
              <label htmlFor="chapterSelect">Hoofdstuk:</label>
              <select
                id="chapterSelect"
                value={selectedChapter}
                onChange={e => setSelectedChapter(parseInt(e.target.value))}
              >
                {Array.from({ length: currentBook?.chapters || 0 }, (_, i) => i + 1).map(ch => (
                  <option key={ch} value={ch}>
                    Hoofdstuk {ch}
                  </option>
                ))}
              </select>
            </div>

            <div className="verses-container">
              {currentChapterVerses.length > 0 ? (
                currentChapterVerses.map(verse => {
                  const verseId = getVerseId(selectedBook, selectedChapter, verse.verse)
                  const isFavorite = favorites.includes(verseId)

                  return (
                    <div key={verse.verse} className={`verse ${isFavorite ? 'favorite' : ''}`}>
                      <span className="verse-number">{verse.verse}</span>
                      <span className="verse-text">{verse.text}</span>
                      <button
                        className={`favorite-btn ${isFavorite ? 'active' : ''}`}
                        onClick={() => toggleFavorite(verseId)}
                        title={isFavorite ? 'Verwijderen uit favorieten' : 'Toevoegen aan favorieten'}
                      >
                        {isFavorite ? '⭐' : '☆'}
                      </button>
                    </div>
                  )
                })
              ) : (
                <p className="no-data">Geen verzen gevonden voor dit hoofdstuk</p>
              )}
            </div>

            <div className="chapter-nav">
              <button
                onClick={() => setSelectedChapter(c => Math.max(1, c - 1))}
                disabled={selectedChapter === 1}
              >
                ← Vorige Hoofdstuk
              </button>
              <span>Hoofdstuk {selectedChapter}</span>
              <button
                onClick={() => setSelectedChapter(c => Math.min(currentBook?.chapters || 1, c + 1))}
                disabled={selectedChapter === (currentBook?.chapters || 1)}
              >
                Volgende Hoofdstuk →
              </button>
            </div>
          </div>
        )}

        {activeTab === 'search' && (
          <div className="search-section">
            <div className="search-box">
              <input
                type="text"
                placeholder="Zoek in de bijbel..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyPress={e => e.key === 'Enter' && handleSearch()}
              />
              <button onClick={handleSearch}>Zoeken</button>
            </div>

            <div className="search-results">
              {searchResults.length > 0 ? (
                searchResults.map((result, idx) => (
                  <div
                    key={idx}
                    className="search-result"
                    onClick={() => goToVerse(result.bookId, result.chapter, result.verse)}
                  >
                    <h4>{result.bookName} {result.chapter}:{result.verse}</h4>
                    <p>{result.text}</p>
                  </div>
                ))
              ) : (
                <p className="no-data">
                  {searchQuery ? 'Geen resultaten gevonden' : 'Voer een zoekterm in'}
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'favorites' && (
          <div className="favorites-section">
            {favorites.length > 0 ? (
              favorites.map(favId => {
                const [bookId, ch, v] = favId.split(':')
                const chapter = parseInt(ch)
                const verse = parseInt(v)
                const bookData = (BibleData.bible as any)[bookId]
                const verseData = bookData?.[chapter]?.find((vr: Verse) => vr.verse === verse)
                const book = books.find(b => b.id === bookId)

                return verseData ? (
                  <div
                    key={favId}
                    className="favorite-item"
                    onClick={() => goToVerse(bookId, chapter, verse)}
                  >
                    <div className="favorite-header">
                      <h4>{book?.name} {chapter}:{verse}</h4>
                      <button
                        className="remove-btn"
                        onClick={e => {
                          e.stopPropagation()
                          toggleFavorite(favId)
                        }}
                      >
                        ✕
                      </button>
                    </div>
                    <p>{verseData.text}</p>
                  </div>
                ) : null
              })
            ) : (
              <p className="no-data">Geen favoriete verzen opgeslagen</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default App
