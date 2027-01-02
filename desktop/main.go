package main

import (
	_ "embed"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

//go:embed app.html
var embeddedAppHTML []byte

func dataDir() string {
	base, err := os.UserConfigDir()
	if err != nil || base == "" {
		base = "."
	}
	dir := filepath.Join(base, "SolinPOS")
	_ = os.MkdirAll(filepath.Join(dir, "backups"), 0o755)
	return dir
}

func findAppBrowser() (string, []string) {
	if runtime.GOOS == "windows" {
		candidates := []string{
			filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(os.Getenv("ProgramFiles"), "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(os.Getenv("LocalAppData"), "Google", "Chrome", "Application", "chrome.exe"),
		}
		for _, c := range candidates {
			if c != "" {
				if _, err := os.Stat(c); err == nil {
					return c, []string{"--app=%URL%", "--window-size=1320,820", "--disable-extensions", "--no-first-run"}
				}
			}
		}
		return "cmd", []string{"/c", "start", "", "%URL%"}
	}

	if runtime.GOOS == "darwin" {
		return "open", []string{"%URL%"}
	}

	for _, bin := range []string{"google-chrome", "chromium", "chromium-browser", "microsoft-edge"} {
		if p, err := exec.LookPath(bin); err == nil {
			return p, []string{"--app=%URL%", "--window-size=1320,820", "--disable-extensions", "--no-first-run"}
		}
	}
	return "xdg-open", []string{"%URL%"}
}

func launchWindow(url string) *exec.Cmd {
	bin, args := findAppBrowser()
	finalArgs := make([]string, len(args))
	for i, a := range args {
		finalArgs[i] = strings.ReplaceAll(a, "%URL%", url)
	}
	cmd := exec.Command(bin, finalArgs...)
	_ = cmd.Start()
	return cmd
}

func main() {
	dir := dataDir()

	// Bind strictly to localhost ephemeral port so no admin firewall prompt appears.
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		os.Exit(1)
	}
	defer ln.Close()

	url := fmt.Sprintf("http://%s/", ln.Addr().String())
	mux := http.NewServeMux()

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write(embeddedAppHTML)
	})

	mux.HandleFunc("/api/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"app":"Solin","status":"ok","mode":"desktop"}`))
	})

	// Optional local backup endpoint for saving JSON copies directly in %APPDATA%\SolinPOS\backups
	mux.HandleFunc("/api/backup", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		name := fmt.Sprintf("solin-backup-%s.json", time.Now().Format("20060102-150405"))
		outPath := filepath.Join(dir, "backups", name)
		body, err := io.ReadAll(io.LimitReader(r.Body, 25<<20))
		if err != nil {
			http.Error(w, "read error", http.StatusBadRequest)
			return
		}
		if err := os.WriteFile(outPath, body, 0o644); err != nil {
			http.Error(w, "write error", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(fmt.Sprintf(`{"ok":true,"path":%q}`, outPath)))
	})

	srv := &http.Server{Handler: mux}

	go func() {
		time.Sleep(180 * time.Millisecond)
		cmd := launchWindow(url)
		if cmd != nil && cmd.Process != nil {
			// On Windows Edge/Chrome app-mode often delegates to an existing process,
			// so wait cleanly; if it exits immediately, keep server alive in background.
			start := time.Now()
			_ = cmd.Wait()
			if time.Since(start) > 4*time.Second {
				_ = srv.Close()
			}
		}
	}()

	_ = srv.Serve(ln)
}
