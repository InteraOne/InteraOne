import { Router, raw } from "express";
import { storageController } from "./storage.controller";
import { authenticate, validateRequest } from "@shared/security/middleware";
import { storageSchema } from "./storage.schema";

const router = Router();

// Get public URL for a Silo object (no auth required)

/**
 * @openapi
 * /storage/public-url/{objectKey}:
 *   get:
 *     summary: Retrieve the public URL for a Silo object
 *     tags:
 *       - Storage
 *     parameters:
 *       - in: path
 *         name: objectKey
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Public object URL retrieved successfully
 */
router.get(
	"/public-url/:objectKey",
	validateRequest(storageSchema.publicUrlParams, "params"),
	storageController.getPublicUrl,
);

// Public proxy — streams a Silo object through the API (no auth).
// Used so browsers never need to reach the internal Silo hostname.

/**
 * @openapi
 * /storage/file:
 *   get:
 *     summary: Stream a file through proxy from Silo storage
 *     tags:
 *       - Storage
 *     parameters:
 *       - in: query
 *         name: fileKey
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: File streamed successfully
 */
router.get(
	"/file",
	validateRequest(storageSchema.proxyFileQuery, "query"),
	storageController.proxyFile,
);

// Apply authentication to all routes below
router.use(authenticate);

/**
 * @openapi
 * /storage/widget-logo-svg:
 *   post:
 *     summary: Upload and sanitize a widget SVG logo
 *     description: Accepts raw image/svg+xml payload (up to 2 MB), sanitizes unsafe SVG elements/attributes, and stores the logo in Silo storage.
 *     tags:
 *       - Storage
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         image/svg+xml:
 *           schema:
 *             type: string
 *             format: binary
 *     responses:
 *       200:
 *         description: Sanitized SVG logo uploaded successfully
 *       400:
 *         description: Invalid or unsafe SVG content
 *       401:
 *         description: Unauthorized
 *       415:
 *         description: Unsupported media type (expected image/svg+xml)
 */
router.post(
  "/widget-logo-svg",
  raw({ type: "image/svg+xml", limit: "2mb" }),
  storageController.uploadWidgetLogoSvg,
);

/**
 * @openapi
 * /storage/presigned-upload:
 *   post:
 *     summary: Generate a presigned upload URL for direct storage push
 *     tags:
 *       - Storage
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - fileName
 *               - fileType
 *             properties:
 *               fileName:
 *                 type: string
 *               fileType:
 *                 type: string
 *     responses:
 *       200:
 *         description: Presigned upload URL generated successfully
 */
router.post(
	"/presigned-upload",
	validateRequest(storageSchema.presignedUpload),
	storageController.generateUploadUrl,
);

/**
 * @openapi
 * /storage/presigned-download:
 *   post:
 *     summary: Generate a presigned download URL for private files
 *     tags:
 *       - Storage
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - fileKey
 *             properties:
 *               fileKey:
 *                 type: string
 *     responses:
 *       200:
 *         description: Presigned download URL generated successfully
 */
router.post(
	"/presigned-download",
	validateRequest(storageSchema.presignedDownload),
	storageController.generateDownloadUrl,
);



/**
 * @openapi
 * /storage/metadata/{fileKey}:
 *   get:
 *     summary: Get metadata details for a specific file key
 *     tags:
 *       - Storage
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: fileKey
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: File metadata details retrieved successfully
 */
router.get(
	"/metadata/:fileKey",
	validateRequest(storageSchema.fileKeyParams, "params"),
	storageController.getFileMetadata,
);

/**
 * @openapi
 * /storage/{fileKey}:
 *   delete:
 *     summary: Delete a file from storage bucket
 *     tags:
 *       - Storage
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: fileKey
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: File deleted successfully
 */
router.delete(
	"/:fileKey",
	validateRequest(storageSchema.fileKeyParams, "params"),
	storageController.deleteFile,
);

export default router;
