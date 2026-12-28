package main

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"

	"github.com/Sanjeever/model-verdict/internal/workbench"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Desktop owns operations that require a native window or system tray.
type Desktop struct {
	app       *application.App
	window    *application.WebviewWindow
	tray      *application.SystemTray
	workspace *workbench.Service
}

func (d *Desktop) SetLocale(locale string) {
	show, exit := "Show Model Verdict", "Quit Model Verdict"
	if locale == "zh-CN" {
		show, exit = "显示 Model Verdict", "退出 Model Verdict"
	}
	menu := d.app.NewMenu()
	menu.Add(show).OnClick(func(*application.Context) { d.show() })
	menu.AddSeparator()
	menu.Add(exit).OnClick(func(*application.Context) { d.app.Quit() })
	d.tray.SetMenu(menu)
}

func (d *Desktop) show() {
	d.window.Restore()
	d.window.Show()
	d.window.Focus()
}

func (d *Desktop) ExportSummary(id, title string) error {
	run, err := d.workspace.Run(id)
	if err != nil {
		return err
	}
	path, err := d.app.Dialog.SaveFileWithOptions(&application.SaveFileDialogOptions{
		Title: title, Window: d.window, Filename: "model-verdict-" + run.ID[:min(8, len(run.ID))] + ".json",
	}).AddFilter("JSON", "*.json").PromptForSingleSelection()
	if path == "" && err == nil {
		return nil
	}
	if err != nil || writeSummary(path, summaryOf(run)) != nil {
		return errors.New("export_error")
	}
	return nil
}

func summaryOf(run workbench.Run) map[string]any {
	summary := map[string]any{
		"schema_version": 1, "run_id": run.ID, "kind": run.Kind, "name": run.Name, "state": run.State,
		"requested_model": run.Connection.Model, "protocol_version": run.ProtocolVersion,
		"started_at": run.StartedAt, "ended_at": run.EndedAt, "planned": run.Planned,
		"finished": run.Finished, "errors": run.Errors,
	}
	if run.Dataset != nil {
		summary["dataset"] = map[string]any{
			"name": run.Dataset.Name, "revision": run.Dataset.Revision, "license": run.Dataset.License,
		}
	}
	if spec := run.Evaluation; spec != nil {
		summary["evaluation"] = map[string]any{
			"scored": run.Scored, "correct": run.Correct, "sample_limit": spec.Limit,
			"concurrency": spec.Parallel, "max_tokens": spec.MaxTokens, "temperature": spec.Temperature,
		}
	}
	if spec := run.Benchmark; spec != nil {
		summary["benchmark"] = map[string]any{
			"concurrency_levels": spec.Levels, "requests_per_level": spec.Requests,
			"warmup_per_level": spec.Warmup, "max_tokens": spec.MaxTokens, "request_usage": spec.RequestUsage,
			"stages": run.Stages,
		}
	}
	return summary
}

func writeSummary(path string, data map[string]any) error {
	file, err := os.CreateTemp(filepath.Dir(path), ".model-verdict-*.json")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	encoder := json.NewEncoder(file)
	encoder.SetIndent("", "  ")
	err = encoder.Encode(data)
	if err == nil {
		err = file.Sync()
	}
	closeErr := file.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(file.Name(), path)
}
