// DOM Elements
const elements = {
    tabBtns: document.querySelectorAll('.tab-btn'),
    bookGrid: document.getElementById('book-grid'),
    emptyState: document.getElementById('empty-state'),
    
    // Upload Modal
    btnOpenUpload: document.getElementById('btn-open-upload'),
    btnCloseUpload: document.getElementById('btn-close-upload'),
    uploadModal: document.getElementById('upload-modal'),
    uploadForm: document.getElementById('upload-form'),
    fileInput: document.getElementById('book-file'),
    fileNameDisplay: document.getElementById('file-name-display'),
    btnSubmitUpload: document.getElementById('btn-submit-upload'),

    // Reader
    pdfReader: document.getElementById('pdf-reader'),
    btnCloseReader: document.getElementById('btn-close-reader'),
    readerTitle: document.getElementById('reader-title'),
    btnPrevPage: document.getElementById('btn-prev-page'),
    btnNextPage: document.getElementById('btn-next-page'),
    pageInput: document.getElementById('page-input'),
    pageCount: document.getElementById('page-count'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    pdfCanvas: document.getElementById('pdf-canvas'),
};

// App State
let currentTab = 'Main Shelf';
let books = [];
let currentPdfDoc = null;
let currentBookId = null;
let currentScale = 1.2;
let pageRendering = false;
let pageNumPending = null;

// Initialize
async function initApp() {
    setupEventListeners();
    await loadBooks();
    renderBooks();
}

function setupEventListeners() {
    // Tabs
    elements.tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentTab = btn.dataset.tab;
            renderBooks();
        });
    });

    // Upload Modal
    elements.btnOpenUpload.addEventListener('click', () => elements.uploadModal.classList.remove('hidden'));
    elements.btnCloseUpload.addEventListener('click', closeUploadModal);
    
    elements.fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            elements.fileNameDisplay.textContent = e.target.files[0].name;
            elements.fileNameDisplay.style.color = 'var(--primary-color)';
        }
    });

    elements.uploadForm.addEventListener('submit', handleUpload);

    // PDF Reader Controls
    elements.btnCloseReader.addEventListener('click', closeReader);
    elements.btnPrevPage.addEventListener('click', () => queueRenderPage(parseInt(elements.pageInput.value) - 1));
    elements.btnNextPage.addEventListener('click', () => queueRenderPage(parseInt(elements.pageInput.value) + 1));
    
    elements.pageInput.addEventListener('change', (e) => {
        let num = parseInt(e.target.value);
        if (num > 0 && num <= currentPdfDoc.numPages) {
            queueRenderPage(num);
        } else {
            e.target.value = elements.pageInput.value; // reset if invalid
        }
    });

    elements.btnZoomIn.addEventListener('click', () => {
        currentScale += 0.2;
        queueRenderPage(parseInt(elements.pageInput.value));
    });
    
    elements.btnZoomOut.addEventListener('click', () => {
        if (currentScale > 0.6) {
            currentScale -= 0.2;
            queueRenderPage(parseInt(elements.pageInput.value));
        }
    });
}

function closeUploadModal() {
    elements.uploadModal.classList.add('hidden');
    elements.uploadForm.reset();
    elements.fileNameDisplay.textContent = 'Pilih File PDF...';
    elements.fileNameDisplay.style.color = '';
}

async function handleUpload(e) {
    e.preventDefault();
    
    const title = document.getElementById('book-title').value;
    const author = document.getElementById('book-author').value;
    const category = document.getElementById('book-category').value;
    const summary = document.getElementById('book-summary').value;
    const file = elements.fileInput.files[0];

    if (!file) return;

    elements.btnSubmitUpload.innerHTML = '<span class="loader"></span> Menyimpan...';
    elements.btnSubmitUpload.disabled = true;

    try {
        const bookData = { title, author, category, summary };
        await DB.addBook(bookData, file);
        await loadBooks();
        renderBooks();
        closeUploadModal();
    } catch (err) {
        console.error("Error saving book:", err);
        alert("Gagal menyimpan buku.");
    } finally {
        elements.btnSubmitUpload.innerHTML = 'Simpan ke Koleksi';
        elements.btnSubmitUpload.disabled = false;
    }
}

async function loadBooks() {
    books = await DB.getAllBooks();
}

function renderBooks() {
    const filteredBooks = books.filter(b => b.status === currentTab);
    elements.bookGrid.innerHTML = '';
    
    if (filteredBooks.length === 0) {
        elements.bookGrid.classList.add('hidden');
        elements.emptyState.classList.remove('hidden');
    } else {
        elements.bookGrid.classList.remove('hidden');
        elements.emptyState.classList.add('hidden');
        
        filteredBooks.forEach(book => {
            const card = document.createElement('div');
            card.className = 'book-card';
            card.onclick = (e) => {
                // Prevent opening reader if clicking buttons
                if(!e.target.closest('button')) {
                    openReader(book.id);
                }
            };
            
            const badgeClass = book.category === 'Kitab' ? 'badge-kitab' : 'badge-umum';
            const dateStr = new Date(book.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
            
            // Move action button logic
            const moveIcon = book.status === 'Main Shelf' ? 'book-open' : 'library';
            const moveTitle = book.status === 'Main Shelf' ? 'Pindah ke Sedang Dibaca' : 'Kembalikan ke Koleksi';
            
            card.innerHTML = `
                <div class="card-header">
                    <span class="category-badge ${badgeClass}">${book.category}</span>
                </div>
                <h3 class="book-title">${book.title}</h3>
                <p class="book-author">${book.author}</p>
                <p class="book-summary">${book.summary || 'Tidak ada ringkasan.'}</p>
                <div class="card-footer">
                    <span class="date-created">${dateStr}</span>
                    <div class="card-actions">
                        <button class="btn-icon" title="${moveTitle}" onclick="toggleBookStatus('${book.id}', '${book.status}')">
                            <i data-lucide="${moveIcon}"></i>
                        </button>
                        <button class="btn-icon" title="Download PDF" onclick="downloadBook('${book.id}', '${book.title}')">
                            <i data-lucide="download"></i>
                        </button>
                        <button class="btn-icon" title="Hapus" onclick="deleteBook('${book.id}')">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </div>
                </div>
            `;
            elements.bookGrid.appendChild(card);
        });
        // Re-init newly added icons
        lucide.createIcons();
    }
}

// Global actions for onclick
window.toggleBookStatus = async function(id, currentStatus) {
    const newStatus = currentStatus === 'Main Shelf' ? 'Reading' : 'Main Shelf';
    await DB.updateBookStatus(id, newStatus);
    await loadBooks();
    renderBooks();
};

window.deleteBook = async function(id) {
    if(confirm("Apakah Anda yakin ingin menghapus buku ini dari koleksi?")) {
        await DB.deleteBook(id);
        await loadBooks();
        renderBooks();
    }
};

window.downloadBook = async function(id, title) {
    const fileBlob = await DB.getBookFile(id);
    if (fileBlob) {
        const url = URL.createObjectURL(fileBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${title}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
};

// --- PDF Reader Logic ---

async function openReader(bookId) {
    currentBookId = bookId;
    const bookMeta = await DB.getBook(bookId);
    const fileBlob = await DB.getBookFile(bookId);
    
    if (!fileBlob || !bookMeta) {
        alert("File PDF tidak ditemukan.");
        return;
    }

    elements.readerTitle.textContent = bookMeta.title;
    elements.pageInput.value = bookMeta.last_page || 1;
    elements.pdfReader.classList.remove('hidden');
    document.body.style.overflow = 'hidden'; // prevent background scrolling
    
    const fileUrl = URL.createObjectURL(fileBlob);
    
    try {
        const loadingTask = pdfjsLib.getDocument(fileUrl);
        currentPdfDoc = await loadingTask.promise;
        elements.pageCount.textContent = currentPdfDoc.numPages;
        
        // Render initial page
        renderPage(parseInt(elements.pageInput.value));
    } catch (err) {
        console.error("Error loading PDF:", err);
        alert("Gagal memuat file PDF.");
        closeReader();
    }
}

function closeReader() {
    elements.pdfReader.classList.add('hidden');
    document.body.style.overflow = '';
    currentPdfDoc = null;
    currentBookId = null;
}

function renderPage(num) {
    pageRendering = true;
    
    currentPdfDoc.getPage(num).then(function(page) {
        const viewport = page.getViewport({scale: currentScale});
        elements.pdfCanvas.height = viewport.height;
        elements.pdfCanvas.width = viewport.width;

        const renderContext = {
            canvasContext: elements.pdfCanvas.getContext('2d'),
            viewport: viewport
        };
        
        const renderTask = page.render(renderContext);

        renderTask.promise.then(function() {
            pageRendering = false;
            if (pageNumPending !== null) {
                renderPage(pageNumPending);
                pageNumPending = null;
            }
        });
    });

    elements.pageInput.value = num;
    updatePageControls(num);
    
    // Save bookmark
    if (currentBookId) {
        DB.updateLastPage(currentBookId, num);
    }
}

function queueRenderPage(num) {
    if (num < 1 || num > currentPdfDoc.numPages) return;
    
    if (pageRendering) {
        pageNumPending = num;
    } else {
        renderPage(num);
    }
}

function updatePageControls(num) {
    elements.btnPrevPage.disabled = num <= 1;
    elements.btnNextPage.disabled = num >= currentPdfDoc.numPages;
    
    // Update opacity for visual feedback
    elements.btnPrevPage.style.opacity = num <= 1 ? 0.3 : 1;
    elements.btnNextPage.style.opacity = num >= currentPdfDoc.numPages ? 0.3 : 1;
}

// Start App
document.addEventListener('DOMContentLoaded', initApp);
