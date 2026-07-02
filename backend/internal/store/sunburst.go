package store

// Sunburst returns a deterministic prefix optimization hierarchy for the
// D3 sunburst visualization. The hierarchy follows the FSD levels:
// IPv4 -> /8 -> /16 -> /21 -> /24. Leaf nodes carry the measured
// optimization percentage and latency; parent nodes roll up as the
// route-weighted average of their descendants.
func (store *Store) Sunburst() *SunburstNode {
	root := &SunburstNode{Name: "IPv4", Prefix: "0.0.0.0/0"}

	// Deterministic pseudo-random generator so the tree is stable per call.
	seed := uint32(2166136261)
	next := func(mod int) int {
		seed ^= seed << 13
		seed ^= seed >> 17
		seed ^= seed << 5
		return int(seed % uint32(mod))
	}

	octets := []int{8, 23, 45, 104, 172, 203}
	for _, first := range octets {
		eight := &SunburstNode{
			Name:   itoa(first) + ".0.0.0/8",
			Prefix: itoa(first) + ".0.0.0/8",
		}

		sixteenCount := 2 + next(3)
		for s := 0; s < sixteenCount; s++ {
			second := next(256)
			sixteen := &SunburstNode{
				Name:   itoa(first) + "." + itoa(second) + ".0.0/16",
				Prefix: itoa(first) + "." + itoa(second) + ".0.0/16",
			}

			twentyOneCount := 2 + next(2)
			for t := 0; t < twentyOneCount; t++ {
				thirdBase := next(32) * 8
				twentyOne := &SunburstNode{
					Name:   itoa(first) + "." + itoa(second) + "." + itoa(thirdBase) + ".0/21",
					Prefix: itoa(first) + "." + itoa(second) + "." + itoa(thirdBase) + ".0/21",
				}

				twentyFourCount := 2 + next(3)
				for f := 0; f < twentyFourCount; f++ {
					third := thirdBase + next(8)
					opt := float64(20 + next(81))     // 20-100% optimized
					latency := float64(8 + next(70))  // 8-77 ms
					routes := 1 + next(6)             // 1-6 representative routes
					leaf := &SunburstNode{
						Name:            itoa(first) + "." + itoa(second) + "." + itoa(third) + ".0/24",
						Prefix:          itoa(first) + "." + itoa(second) + "." + itoa(third) + ".0/24",
						OptimizationPct: opt,
						AvgLatencyMs:    latency,
						RouteCount:      routes,
					}
					twentyOne.Children = append(twentyOne.Children, leaf)
				}
				rollUp(twentyOne)
				sixteen.Children = append(sixteen.Children, twentyOne)
			}
			rollUp(sixteen)
			eight.Children = append(eight.Children, sixteen)
		}
		rollUp(eight)
		root.Children = append(root.Children, eight)
	}

	rollUp(root)

	return root
}

// rollUp computes route-weighted optimization and latency plus total route
// count for a parent node from its immediate children.
func rollUp(node *SunburstNode) {
	if len(node.Children) == 0 {
		return
	}

	var totalRoutes int
	var weightedOpt float64
	var weightedLatency float64
	for _, child := range node.Children {
		totalRoutes += child.RouteCount
		weightedOpt += child.OptimizationPct * float64(child.RouteCount)
		weightedLatency += child.AvgLatencyMs * float64(child.RouteCount)
	}

	node.RouteCount = totalRoutes
	if totalRoutes > 0 {
		node.OptimizationPct = round1(weightedOpt / float64(totalRoutes))
		node.AvgLatencyMs = round1(weightedLatency / float64(totalRoutes))
	}
}

func itoa(value int) string {
	if value == 0 {
		return "0"
	}

	digits := [10]byte{}
	index := len(digits)
	for value > 0 {
		index--
		digits[index] = byte('0' + value%10)
		value /= 10
	}

	return string(digits[index:])
}
