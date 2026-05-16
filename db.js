// ===== db.js — localStorage-based storage =====
// Metadata disimpan di localStorage key "maktabah_books" sebagai JSON array.
// File PDF disimpan di localStorage key "maktabah_file_{id}" sebagai base64 data URL.

const BOOKS_KEY = 'maktabah_books';
const FILE_PREFIX = 'maktabah_file_';

// Helper to generate UUID v4
function uuidv4() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = (Math.random() * 16) | 0,
            v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

// Helper: convert File/Blob → base64 data URL
function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result); // data:application/pdf;base64,...
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

// Helper: convert base64 data URL → Blob
function base64ToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const mime = parts[0].match(/:(.*?);/)[1];
    const bstr = atob(parts[1]);
    const n = bstr.length;
    const u8arr = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
        u8arr[i] = bstr.charCodeAt(i);
    }
    return new Blob([u8arr], { type: mime });
}

// ---- Internal helpers ----

function _getBooks() {
    try {
        const raw = localStorage.getItem(BOOKS_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

function _saveBooks(books) {
    localStorage.setItem(BOOKS_KEY, JSON.stringify(books));
}

// ===== Public DB API (same interface as before, but sync-friendly) =====

const DB = {
    async getAllBooks() {
        const books = _getBooks();
        // Sort by created_at descending
        return books.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    },

    async getBook(id) {
        const books = _getBooks();
        return books.find((b) => b.id === id) || null;
    },

    async getBookFile(id) {
        const dataUrl = localStorage.getItem(FILE_PREFIX + id);
        if (!dataUrl) return null;
        return base64ToBlob(dataUrl);
    },

    async addBook(bookData, fileBlob) {
        const id = uuidv4();
        const newBook = {
            id,
            ...bookData,
            created_at: new Date().toISOString(),
            last_page: 1,
            status: 'Main Shelf', // 'Main Shelf' | 'Reading'
        };

        // Save metadata
        const books = _getBooks();
        books.push(newBook);
        _saveBooks(books);

        // Save PDF as base64
        const base64 = await blobToBase64(fileBlob);
        try {
            localStorage.setItem(FILE_PREFIX + id, base64);
        } catch (e) {
            // Quota exceeded — remove the metadata we just added and re-throw
            const rollback = _getBooks().filter((b) => b.id !== id);
            _saveBooks(rollback);
            throw new Error(
                'Penyimpanan penuh! File PDF terlalu besar untuk disimpan di browser. Coba file yang lebih kecil.'
            );
        }

        return newBook;
    },

    async updateBookStatus(id, newStatus) {
        const books = _getBooks();
        const book = books.find((b) => b.id === id);
        if (book) {
            book.status = newStatus;
            _saveBooks(books);
        }
    },

    async updateLastPage(id, pageNum) {
        const books = _getBooks();
        const book = books.find((b) => b.id === id);
        if (book) {
            book.last_page = pageNum;
            _saveBooks(books);
        }
    },

    async deleteBook(id) {
        const books = _getBooks().filter((b) => b.id !== id);
        _saveBooks(books);
        localStorage.removeItem(FILE_PREFIX + id);
    },
};
