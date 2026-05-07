const form = document.getElementById("medForm");
const previewBtn = document.getElementById("previewBtn");
const previewBox = document.getElementById("previewBox");
const messageBox = document.getElementById("messageBox");
const submitBtn = document.getElementById("submitBtn");

// OTP elements
const sendOtpBtn = document.getElementById("sendOtpBtn");
const verifyOtpBtn = document.getElementById("verifyOtpBtn");
const mobileInput = document.getElementById("mobnumber");
const otpInput = document.getElementById("otp");
const otpSection = document.getElementById("otpSection");

let phoneE164 = "";

function showMessage(message, type = "success") {
  if (!messageBox) return;

  messageBox.classList.remove(
    "hidden",
    "bg-red-100",
    "text-red-700",
    "border-red-300",
    "bg-green-100",
    "text-green-700",
    "border-green-300"
  );

  messageBox.classList.add("border");

  if (type === "error") {
    messageBox.classList.add("bg-red-100", "text-red-700", "border-red-300");
  } else {
    messageBox.classList.add("bg-green-100", "text-green-700", "border-green-300");
  }

  messageBox.textContent = message;
}

function hideMessageAfterDelay(delay = 3000) {
  if (!messageBox) return;

  setTimeout(() => {
    messageBox.classList.add("hidden");
  }, delay);
}

function setPreview(data) {
  if (!previewBox) return;
  previewBox.classList.remove("hidden");
  previewBox.textContent = JSON.stringify(data, null, 2);
}

function clearPreview() {
  if (!previewBox) return;
  previewBox.textContent = "";
  previewBox.classList.add("hidden");
}

function buildPayload() {
  if (!form) return null;

  const fd = new FormData(form);
  const data = Object.fromEntries(fd.entries());

  return {
    category_id: (data.category_id || "").trim(),
    sku: (data.sku || "").trim(),
    name: (data.name || "").trim(),
    generic_name: (data.generic_name || "").trim(),
    brand_name: (data.brand_name || "").trim(),
    form: (data.form || "").trim(),
    strength: (data.strength || "").trim(),
    pack_size: (data.pack_size || "").trim(),
    description: (data.description || "").trim(),
    image_url: (data.image_url || "").trim(),
    mrp_price: Number(data.mrp_price || 0),
    offer_price: Number(data.offer_price || 0),
    tax_percent: Number(data.tax_percent || 0),
    is_rx_required: document.getElementById("is_rx_required")?.checked || false,
    tags: (data.tags || "")
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag !== "")
  };
}

function validatePayload(payload) {
  if (!payload) return "Form not found";
  if (!payload.category_id) return "Category ID is required";
  if (!payload.sku) return "SKU is required";
  if (!payload.name) return "Medicine name is required";
  if (payload.mrp_price < 0) return "MRP price cannot be negative";
  if (payload.offer_price < 0) return "Offer price cannot be negative";
  if (payload.tax_percent < 0) return "Tax percent cannot be negative";
  return null;
}

function normalizeIndianPhone(rawNumber) {
  const cleaned = rawNumber.replace(/\D/g, "");

  if (cleaned.length === 10) return `+91${cleaned}`;
  if (cleaned.length === 12 && cleaned.startsWith("91")) return `+${cleaned}`;
  if (rawNumber.startsWith("+91") && cleaned.length === 12) return `+${cleaned}`;

  return null;
}

// Preview
if (previewBtn) {
  previewBtn.addEventListener("click", () => {
    const payload = buildPayload();
    setPreview(payload);
  });
}

// Request OTP via backend
if (sendOtpBtn) {
  sendOtpBtn.addEventListener("click", async () => {
    const rawPhone = mobileInput?.value?.trim() || "";
    const normalizedPhone = normalizeIndianPhone(rawPhone);

    if (!normalizedPhone) {
      showMessage("Please enter a valid Indian mobile number", "error");
      return;
    }

    phoneE164 = normalizedPhone;
    const payload = { phone_e164: phoneE164 };
    setPreview(payload);

    try {
      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = "Sending OTP...";

      const response = await fetch("http://127.0.0.1:5000/api/request-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      let result = null;
      try {
        result = await response.json();
      } catch (_) {}

      if (!response.ok) {
        showMessage(result?.message || `Failed with status ${response.status}`, "error");
        return;
      }

      console.log("OTP Sent:", result);
      showMessage("OTP sent successfully", "success");
      hideMessageAfterDelay();

      if (otpSection) otpSection.classList.remove("hidden");
      if (verifyOtpBtn) verifyOtpBtn.classList.remove("hidden");
    } catch (error) {
      console.error("Request OTP Error:", error);
      showMessage("Something went wrong while requesting OTP", "error");
    } finally {
      sendOtpBtn.disabled = false;
      sendOtpBtn.textContent = "Send OTP";
    }
  });
}

// Verify OTP via backend
if (verifyOtpBtn) {
  verifyOtpBtn.addEventListener("click", async () => {
    const otp = otpInput?.value?.trim() || "";

    if (!phoneE164) {
      showMessage("Please request OTP first", "error");
      return;
    }

    if (!otp) {
      showMessage("Please enter OTP", "error");
      return;
    }

    const payload = {
      phone_e164: phoneE164,
      otp
    };

    setPreview(payload);

    try {
      verifyOtpBtn.disabled = true;
      verifyOtpBtn.textContent = "Verifying...";

      const response = await fetch("http://127.0.0.1:5000/api/verify-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      let result = null;
      try {
        result = await response.json();
      } catch (_) {}

      if (!response.ok) {
        showMessage(result?.message || `Failed with status ${response.status}`, "error");
        return;
      }

      console.log("OTP Verified:", result);
      showMessage("OTP verified successfully", "success");
      hideMessageAfterDelay();

      if (result.ok && result.user?.id) {
        alert("user logged in");
      }
    } catch (error) {
      console.error("Verify OTP Error:", error);
      showMessage("Something went wrong while verifying OTP", "error");
    } finally {
      verifyOtpBtn.disabled = false;
      verifyOtpBtn.textContent = "Verify OTP";
    }
  });
}

// Submit medicine via backend
if (form) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const payload = buildPayload();
    const error = validatePayload(payload);

    if (error) {
      showMessage(error, "error");
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Submitting...";
      }

      const fileInput = document.getElementById("medicine_image");
      const file = fileInput?.files?.[0];

      const fd = new FormData();
      fd.append("category_id", payload.category_id);
      fd.append("sku", payload.sku);
      fd.append("name", payload.name);
      fd.append("generic_name", payload.generic_name);
      fd.append("brand_name", payload.brand_name);
      fd.append("form", payload.form);
      fd.append("strength", payload.strength);
      fd.append("pack_size", payload.pack_size);
      fd.append("description", payload.description);
      fd.append("image_url", payload.image_url);
      fd.append("mrp_price", String(payload.mrp_price));
      fd.append("offer_price", String(payload.offer_price));
      fd.append("tax_percent", String(payload.tax_percent));
      fd.append("is_rx_required", String(payload.is_rx_required));
      fd.append("tags", payload.tags.join(","));

      if (file) {
        fd.append("medicine_image", file);
      }

      const previewPayload = {
        ...payload,
        image_url: file ? file.name : payload.image_url
      };
      setPreview(previewPayload);

      const response = await fetch("http://127.0.0.1:5000/api/upload-and-create-medicine", {
        method: "POST",
        body: fd
      });

      let result = null;
      try {
        result = await response.json();
        await console.log(result);
      } catch (_) {}

      if (!response.ok) {
        console.error("Submit Medicine Error:", result);
        showMessage(result?.message || `Failed with status ${response.status}`, "error");
        return;
      }

      alert("medicine added successfully");

      console.log("Medicine Success:", result);    
      showMessage("Medicine added successfully", "success");
      hideMessageAfterDelay();

      // clear complete form
      form.reset();

      // clear file input manually
      if (fileInput) {
        fileInput.value = "";
      }

      // clear preview
      clearPreview();
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Medicine Submit Error:", error);
      }
      showMessage("Something went wrong while submitting medicine", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Submit Medicine";
      }
    }
  });
}