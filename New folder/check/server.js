require("dotenv").config();

const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const axios = require("axios");
const { uploadFileToFileBrowser } = require("./fileBrowserUpload");

const app = express();

app.use(cors());
app.use(express.json());

const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    cb(null, file.originalname);
  }
});

const upload = multer({ storage });

// In-memory auth store for local admin tool
let authState = {
  cookieHeader: "",
  token: "",
  user: null,
  verified: false
};

app.get("/", (req, res) => {
  res.json({ ok: true, message: "Backend running" });
});

// Request OTP via backend
app.post("/api/request-otp", async (req, res) => {
  try {
    const { phone_e164 } = req.body;

    if (!phone_e164) {
      return res.status(400).json({
        ok: false,
        message: "phone_e164 is required"
      });
    }

    const response = await axios.post(
      "https://api.jivahealth.in/api/v1/auth/request-otp",
      { phone_e164 },
      {
        headers: {
          "Content-Type": "application/json"
        }
      }
    );

    return res.status(200).json(response.data);
  } catch (error) {
    console.error("REQUEST OTP ERROR:", error?.response?.data || error.message);

    return res.status(error?.response?.status || 500).json({
      ok: false,
      message: error?.response?.data?.message || error.message || "Failed to request OTP"
    });
  }
});

// Verify OTP via backend and capture auth
app.post("/api/verify-otp", async (req, res) => {
  try {
    const { phone_e164, otp } = req.body;

    if (!phone_e164 || !otp) {
      return res.status(400).json({
        ok: false,
        message: "phone_e164 and otp are required"
      });
    }

    const response = await axios.post(
      "https://api.jivahealth.in/api/v1/auth/verify-otp",
      { phone_e164, otp },
      {
        headers: {
          "Content-Type": "application/json"
        },
        withCredentials: true,
        validateStatus: () => true
      }
    );

    const data = response.data;
    const setCookie = response.headers["set-cookie"];

    // Save auth state if available
    if (Array.isArray(setCookie) && setCookie.length > 0) {
      authState.cookieHeader = setCookie.map((cookie) => cookie.split(";")[0]).join("; ");
    }

    if (data?.token) {
      authState.token = data.token;
    }

    if (data?.ok) {
      authState.verified = true;
      authState.user = data.user || null;
    }

    return res.status(response.status).json({
      ...data,
      debug: {
        hasCookie: !!authState.cookieHeader,
        hasToken: !!authState.token,
        verified: authState.verified
      }
    });
  } catch (error) {
    console.error("VERIFY OTP ERROR:", error?.response?.data || error.message);

    return res.status(error?.response?.status || 500).json({
      ok: false,
      message: error?.response?.data?.message || error.message || "Failed to verify OTP"
    });
  }
});

// Upload image + create medicine
app.post("/api/upload-and-create-medicine", upload.single("medicine_image"), async (req, res) => {
  let uploadedLocalPath = "";

  try {
    if (!authState.verified) {
      return res.status(401).json({
        ok: false,
        message: "Not authenticated. Please verify OTP first."
      });
    }

    const body = req.body;
    const file = req.file;

    let finalImageName = (body.image_url || "").trim();

    // 1. Upload image to file browser if file provided
    if (file) {
      uploadedLocalPath = file.path;

      const uploadResult = await uploadFileToFileBrowser(uploadedLocalPath);

      if (!uploadResult.success) {
        return res.status(500).json({
          ok: false,
          message: "Image upload failed"
        });
      }

      finalImageName = uploadResult.fileName;
    }

    // 2. Build medicine payload
    const payload = {
      category_id: (body.category_id || "").trim(),
      sku: (body.sku || "").trim(),
      name: (body.name || "").trim(),
      generic_name: (body.generic_name || "").trim(),
      brand_name: (body.brand_name || "").trim(),
      form: (body.form || "").trim(),
      strength: (body.strength || "").trim(),
      pack_size: (body.pack_size || "").trim(),
      description: (body.description || "").trim(),
      image_url: finalImageName,
      mrp_price: Number(body.mrp_price || 0),
      offer_price: Number(body.offer_price || 0),
      tax_percent: Number(body.tax_percent || 0),
      is_rx_required: body.is_rx_required === "true" || body.is_rx_required === true,
      tags: typeof body.tags === "string"
        ? body.tags.split(",").map((tag) => tag.trim()).filter(Boolean)
        : Array.isArray(body.tags)
          ? body.tags
          : []
    };

    const headers = {
      "Content-Type": "application/json"
    };

    if (authState.cookieHeader) {
      headers["Cookie"] = authState.cookieHeader;
    }

    if (authState.token) {
      headers["Authorization"] = `Bearer ${authState.token}`;
    }

    // 3. Create medicine via backend
    const medicineResponse = await axios.post(
      "https://api.jivahealth.in/api/v1/admin/medicines",
      payload,
      {
        headers,
        withCredentials: true,
        validateStatus: () => true
      }
    );

    if (medicineResponse.status >= 400) {
      console.error("UPLOAD MEDICINE ERROR:", medicineResponse.data);
      return res.status(medicineResponse.status).json({
        ok: false,
        message: medicineResponse.data?.message || "Medicine API failed",
        debug: {
          hasCookie: !!authState.cookieHeader,
          hasToken: !!authState.token,
          payload
        }
      });
    }

    return res.status(200).json({
      ok: true,
      message: "Medicine created successfully",
      image_file_name: finalImageName,
      medicine_result: medicineResponse.data
    });
  } catch (error) {
    console.error("UPLOAD AND CREATE ERROR:", error?.response?.data || error.message);

    return res.status(error?.response?.status || 500).json({
      ok: false,
      message: error?.response?.data?.message || error.message || "Something went wrong"
    });
  } finally {
    if (uploadedLocalPath && fs.existsSync(uploadedLocalPath)) {
      fs.unlinkSync(uploadedLocalPath);
    }
  }
});

app.listen(process.env.PORT || 5000, () => {
  console.log(`Server running on port ${process.env.PORT || 5000}`);
});