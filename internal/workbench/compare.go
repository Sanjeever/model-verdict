package workbench

import "errors"

func (s *Service) Compare(baselineID, candidateID string, changedOnly bool, offset, limit int) (Comparison, error) {
	if baselineID == candidateID || !requestedPage(offset, limit) {
		return Comparison{}, errors.New("invalid_comparison")
	}
	base, err := s.Run(baselineID)
	if err != nil {
		return Comparison{}, err
	}
	next, err := s.Run(candidateID)
	if err != nil {
		return Comparison{}, err
	}
	if base.Dataset == nil || next.Dataset == nil || base.Evaluation == nil || next.Evaluation == nil ||
		base.ProtocolVersion != next.ProtocolVersion || base.Dataset.Revision != next.Dataset.Revision ||
		base.Evaluation.Limit != next.Evaluation.Limit {
		return Comparison{}, errors.New("incompatible_comparison")
	}
	compare := Comparison{Baseline: base, Candidate: next, Pairs: []Pair{}}
	const paired = ` FROM results b JOIN results c ON c.idx=b.idx AND c.sample_id=b.sample_id
		WHERE b.run_id=? AND c.run_id=?`
	args := []any{baselineID, candidateID}
	row := s.db.QueryRow(`SELECT COUNT(*),
		COUNT(CASE WHEN b.outcome IN ('correct','incorrect','invalid_answer') AND c.outcome IN ('correct','incorrect','invalid_answer') THEN 1 END),
		COUNT(CASE WHEN b.outcome='correct' AND c.outcome IN ('incorrect','invalid_answer') THEN 1 END),
		COUNT(CASE WHEN b.outcome IN ('incorrect','invalid_answer') AND c.outcome='correct' THEN 1 END)`+paired, args...)
	if err := row.Scan(&compare.TotalPairs, &compare.Comparable, &compare.Regressions, &compare.Improvements); err != nil {
		return Comparison{}, storeError(err)
	}
	filter := ""
	if changedOnly {
		filter = " AND b.outcome<>c.outcome"
		if err := s.db.QueryRow("SELECT COUNT(*)"+paired+filter, args...).Scan(&compare.TotalPairs); err != nil {
			return Comparison{}, storeError(err)
		}
	}
	rows, err := s.db.Query(`SELECT b.idx, b.sample_id, b.subset, b.outcome, c.outcome`+paired+filter+
		" ORDER BY b.idx LIMIT ? OFFSET ?", append(args, limit, offset)...)
	if err != nil {
		return Comparison{}, storeError(err)
	}
	defer rows.Close()
	for rows.Next() {
		var pair Pair
		if err := rows.Scan(&pair.Index, &pair.SampleID, &pair.Subset, &pair.Baseline, &pair.Candidate); err != nil {
			return Comparison{}, storeError(err)
		}
		compare.Pairs = append(compare.Pairs, pair)
	}
	return compare, storeError(rows.Err())
}
