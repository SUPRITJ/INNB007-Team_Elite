import sys
import cv2
import numpy as np
import math

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

def calculate_entropy(img):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    lsb = gray & 1
    counts = np.bincount(lsb.flatten(), minlength=2)
    probabilities = counts / np.sum(counts)
    probabilities = probabilities[probabilities > 0]
    entropy = -np.sum(probabilities * np.log2(probabilities))
    return entropy * 100

def calculate_lsb_autocorrelation(img):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    lsb = gray & 1
    flat = lsb.flatten().astype(float)
    a = flat[:-1]; b = flat[1:]
    if np.std(a) == 0 or np.std(b) == 0: return 0
    return np.corrcoef(a, b)[0, 1]

def calculate_edge_density(img):
    edges = cv2.Canny(img, 100, 200)
    return (np.sum(edges) / (img.shape[0] * img.shape[1])) * 100

def rs_analysis_simple(img):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(int)
    h, w = gray.shape
    crop = gray[h//3:2*h//3, :] 
    
    mask = np.array([1, 0, 0, 1]) 
    flat = crop.flatten()
    flat = flat[:len(flat) - (len(flat) % 4)]
    groups = flat.reshape(-1, 4)
    
    flipped = groups ^ mask
    
    orig_smooth = np.sum(np.abs(groups[:, :-1] - groups[:, 1:]), axis=1)
    flip_smooth = np.sum(np.abs(flipped[:, :-1] - flipped[:, 1:]), axis=1)
    
    Rm = np.sum(flip_smooth > orig_smooth)
    Sm = np.sum(flip_smooth < orig_smooth)
    total = len(groups)
    
    if total == 0: return 0
    
    diff_percent = abs(Rm - Sm) / total * 100
    
    if diff_percent < 1.0: return 100
    if diff_percent < 5.0: return 50
    return 0

def analyze_image(image_path):
    img = cv2.imread(image_path)
    if img is None:
        print("Error: Could not read file.")
        return

    print("-" * 40)
    print(f"SHADOWGUARD: 4-PARAMETER ANALYSIS")
    print("-" * 40)
    print(f"File: {image_path.split('/')[-1]}")

    entropy = calculate_entropy(img)
    lsb_corr = calculate_lsb_autocorrelation(img)
    edge_density = calculate_edge_density(img)
    rs_score = rs_analysis_simple(img)

    print(f"\n[KEY METRICS]")
    print(f"Entropy & Chaos: {entropy:.2f}% (Normal: < 90%)")
    print(f"LSB Autocorrelation: {lsb_corr:.5f} (Normal: > 0.005)")
    print(f"Edge Density: {edge_density:.2f}% (Higher is safer)")
    print(f"RS Analysis Score: {rs_score}% (Normal: 0%)")

    verdict = "SAFE"
    reason = "Natural image structure verified."
    color_code = "GREEN" # Default safe color
    details = []

    is_hd = edge_density > 5.0

    if entropy > 98.0 and abs(lsb_corr) < 0.005:
        verdict = "RISKY (CRITICAL)"
        reason = "Embedded File Detected (PDF/ZIP/Encrypted)"
        color_code = "RED"
        details.append("Max Entropy with Zero Correlation")

    elif rs_score > 80:
        verdict = "WARNING"
        reason = "Hidden Text/Code Detected"
        color_code = "YELLOW"
        details.append("LSB Bit Flipping Detected (RS Analysis)")
    
    elif entropy > 90.0 and not is_hd:
        verdict = "WARNING"
        reason = "Abnormal Randomness"
        color_code = "YELLOW"
        details.append("High Entropy in Simple Image")

    elif entropy > 90.0 and is_hd and abs(lsb_corr) > 0.01:
        verdict = "SAFE"
        reason = "High-Quality Image (Natural Noise)"
        color_code = "GREEN"
        details.append("High entropy is due to complex edges, not hidden data.")

    print("-" * 40)
    
    # We print the color code clearly so the UI can parse it if needed
    if color_code == "RED":
        print(f"🔴 RESULT: {verdict}")
    elif color_code == "YELLOW":
        print(f"🟡 RESULT: {verdict}")
    else:
        print(f"🟢 RESULT: {verdict}")
    
    print(f"   DETECTED: {reason}")
    
    if details:
        print(f"   EVIDENCE: {', '.join(details)}")
        
    print("-" * 40)
    sys.stdout.flush()

if __name__ == "__main__":
    if len(sys.argv) > 1:
        analyze_image(sys.argv[1])
    else:
        print("No file provided")