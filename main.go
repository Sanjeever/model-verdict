package main

import (
	"embed"
	"log"
	"os"
	"path/filepath"
	"runtime"

	"github.com/Sanjeever/model-verdict/internal/workbench"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed frontend/public/icon.png
var icon []byte

func main() {
	directory := os.Getenv("MODEL_VERDICT_DATA_DIR")
	if directory == "" {
		config, err := os.UserConfigDir()
		if err != nil {
			log.Fatal(err)
		}
		directory = filepath.Join(config, "Model Verdict")
	}
	var window *application.WebviewWindow
	app := application.New(application.Options{
		Name:        "Model Verdict",
		Icon:        icon,
		Description: "Local model evaluation and inference benchmarking",
		Assets:      application.AssetOptions{Handler: application.AssetFileServerFS(assets)},
		Mac:         application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: true},
		Windows:     application.WindowsOptions{WebviewUserDataPath: filepath.Join(directory, "webview")},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "com.sanjeever.model-verdict",
			OnSecondInstanceLaunch: func(_ application.SecondInstanceData) {
				if window != nil {
					window.Restore()
					window.Show()
					window.Focus()
				}
			},
		},
	})
	workspace, err := workbench.New(filepath.Join(directory, "workspace.db"))
	if err != nil {
		log.Fatal(err)
	}
	app.RegisterService(application.NewService(workspace))
	window = app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name: "main", Title: "Model Verdict",
		Width: 1320, Height: 850, MinWidth: 760, MinHeight: 560,
		Frameless: runtime.GOOS != "darwin",
		Mac: application.MacWindow{
			InvisibleTitleBarHeight: 48,
			TitleBar:                application.MacTitleBarHiddenInset,
		},
		BackgroundColour: application.NewRGB(246, 247, 244),
		URL:              "/",
	})
	desktop := &Desktop{app: app, window: window, workspace: workspace, tray: app.SystemTray.New()}
	desktop.tray.SetIcon(icon).OnClick(desktop.show)
	desktop.tray.SetTooltip("Model Verdict")
	desktop.SetLocale("en")
	app.RegisterService(application.NewService(desktop))
	window.RegisterHook(events.Common.WindowClosing, func(event *application.WindowEvent) {
		if workspace.HasActiveRun() {
			event.Cancel()
			window.Hide()
		}
	})
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
