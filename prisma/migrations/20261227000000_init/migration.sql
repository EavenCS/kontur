-- CreateTable
CREATE TABLE "Account" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "created" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Session" (
    "token" TEXT NOT NULL PRIMARY KEY,
    "expires" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "data" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "demo" BOOLEAN NOT NULL DEFAULT false
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "vatId" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "created" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "price" BIGINT NOT NULL,
    "tax" INTEGER NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "number" TEXT,
    "date" TEXT NOT NULL,
    "due" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "intro" TEXT NOT NULL,
    "closing" TEXT NOT NULL,
    "items" TEXT NOT NULL,
    "small" BOOLEAN NOT NULL,
    "net" BIGINT NOT NULL,
    "gross" BIGINT NOT NULL,
    "snapshot" TEXT NOT NULL,
    "pdf" TEXT,
    "finalized" TEXT,
    "created" TEXT NOT NULL,
    "sourceId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "Document_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Document_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Cancellation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "pdf" TEXT NOT NULL,
    CONSTRAINT "Cancellation_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Entry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "partner" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "vat" BIGINT NOT NULL,
    "tax" INTEGER,
    "documentId" TEXT,
    "receiptId" TEXT,
    "created" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "Entry_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Entry_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "Receipt" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Receipt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "hash" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "created" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Audit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "at" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "details" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Account_username_key" ON "Account"("username");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_number_key" ON "Customer"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Document_number_key" ON "Document"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Document_sourceId_key" ON "Document"("sourceId");

-- CreateIndex
CREATE INDEX "Document_customerId_date_idx" ON "Document"("customerId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Cancellation_documentId_key" ON "Cancellation"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "Entry_receiptId_key" ON "Entry"("receiptId");

-- CreateIndex
CREATE INDEX "Entry_documentId_idx" ON "Entry"("documentId");

-- CreateIndex
CREATE INDEX "Entry_date_idx" ON "Entry"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_hash_key" ON "Receipt"("hash");

-- CreateIndex
CREATE INDEX "Audit_ref_idx" ON "Audit"("ref");

CREATE TRIGGER protect_document BEFORE UPDATE ON Document WHEN OLD.finalized IS NOT NULL BEGIN SELECT RAISE(ABORT,'Festgeschrieben'); END;
CREATE TRIGGER keep_document BEFORE DELETE ON Document WHEN OLD.finalized IS NOT NULL BEGIN SELECT RAISE(ABORT,'Festgeschrieben'); END;
CREATE TRIGGER protect_payment BEFORE UPDATE ON Entry WHEN OLD.documentId IS NOT NULL BEGIN SELECT RAISE(ABORT,'Zahlung'); END;
CREATE TRIGGER keep_payment BEFORE DELETE ON Entry WHEN OLD.documentId IS NOT NULL BEGIN SELECT RAISE(ABORT,'Zahlung'); END;
CREATE TRIGGER protect_cancellation BEFORE UPDATE ON Cancellation BEGIN SELECT RAISE(ABORT,'Storno'); END;
CREATE TRIGGER keep_cancellation BEFORE DELETE ON Cancellation BEGIN SELECT RAISE(ABORT,'Storno'); END;
CREATE TRIGGER protect_audit BEFORE UPDATE ON Audit BEGIN SELECT RAISE(ABORT,'Protokoll'); END;
CREATE TRIGGER keep_audit BEFORE DELETE ON Audit BEGIN SELECT RAISE(ABORT,'Protokoll'); END;
