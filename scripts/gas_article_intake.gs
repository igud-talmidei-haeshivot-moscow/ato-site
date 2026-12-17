/**
 * Google Apps Script webhook для приёма статей из Telegram-бота АТО.
 * Принимает POST JSON: { filename, mimeType, contentBase64, folderId }
 * Сохраняет файл в указанную папку Google Диска.
 * Для plain text (mimeType = "text/plain") создаёт Google Документ.
 * Возвращает JSON: { ok: true, fileId, url }
 */

const ALLOWED_FOLDERS = [
  '1amwwzEks1r-hGhilJGrK2VIg5Na0ZExw', // редакция спарка
  '1aZ3USWNcEYmjYUnHPRWGRL30RBJj6lbR', // На вёрстку
];

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({ ok: true, service: 'ato-article-intake' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Empty request body' });
    }

    const body = JSON.parse(e.postData.contents);
    const filename = String(body.filename || '').trim();
    const mimeType = String(body.mimeType || 'application/octet-stream').trim();
    const contentBase64 = String(body.contentBase64 || '');
    const folderId = String(body.folderId || ALLOWED_FOLDERS[0]).trim();

    if (!filename || !contentBase64) {
      return jsonResponse({ ok: false, error: 'Missing filename or contentBase64' });
    }

    const folder = DriveApp.getFolderById(folderId);
    const bytes = Utilities.base64Decode(contentBase64);

    let file;
    if (mimeType === 'text/plain') {
      const text = Utilities.newBlob(bytes, 'text/plain', filename).getDataAsString('UTF-8');
      const docName = filename.replace(/\.txt$/i, '');
      const doc = DocumentApp.create(docName);
      doc.getBody().setText(text);
      doc.saveAndClose();
      file = DriveApp.getFileById(doc.getId());
      file.moveTo(folder);
    } else {
      const blob = Utilities.newBlob(bytes, mimeType, filename);
      file = folder.createFile(blob);
    }

    return jsonResponse({
      ok: true,
      fileId: file.getId(),
      url: file.getUrl(),
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: String(err && err.message ? err.message : err),
    });
  }
}
