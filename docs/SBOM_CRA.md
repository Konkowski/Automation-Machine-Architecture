# SBOM for the Cyber Resilience Act

AMA writes the SBOM of a machine in **CycloneDX 1.6 JSON**. The Cyber Resilience Act (Regulation (EU) 2024/2847, Annex I, Part II, point 1) asks for a "commonly used and machine-readable format" and does not name one. The German BSI guideline TR-03183-2 accepts CycloneDX from version 1.6.

Where to get it:

- **Assembly → SBOM → CycloneDX file**, or **Verify and export → SBOM for the CRA**.
- In the Git export of the machine: `sbom/machine.cdx.json`, updated at every export.

## What is in it

| In the file | Comes from |
|---|---|
| The machine, its version and manufacturer | Machine data and the panel in Assembly → SBOM |
| Each device, and its firmware as a separate component | SBOM rows of type Hardware, Network, Security |
| Software and services | SBOM rows of type Software, Service |
| The PLC blocks of the machine, with their versions | Assembly tree |
| What depends on what | Assembly tree and SBOM rows |

Left out on purpose: IP and MAC addresses, PLC source code, known vulnerabilities, and rows with "Goes in the CRA SBOM" unticked. Untick it for parts with no firmware or software inside (motors, sensors, valves) and for what is not delivered with the machine (service laptop, customer network). The contents of third-party firmware are declared as *unknown*.

A value that is missing or is a placeholder ("TBC", "xxxx") is left out too. The yes/no questions in Assembly → SBOM say what is missing.

## Continuous checking

A scanner recognises a component by its **CPE** (industrial firmware) or **purl** (open source packages). Search the CPE on <https://nvd.nist.gov/products/cpe/search>, take the one of the *firmware* (`cpe:2.3:o:...`), and leave `*` as its version: AMA writes the installed one. A component without CPE or purl is in the SBOM, but its vulnerabilities will not be found.

Example with [OWASP Dependency-Track](https://dependencytrack.org), which keeps checking the uploaded SBOM as new vulnerabilities are published. Run it in the pipeline of the machine's repository at every release:

```bash
curl -X POST "https://dtrack.example.com/api/v1/bom" \
     -H "X-Api-Key: $DTRACK_API_KEY" \
     -F "autoCreate=true" \
     -F "projectName=TP-200" \
     -F "projectVersion=1.0.0" \
     -F "bom=@sbom/machine.cdx.json"
```

## Not covered

BSI TR-03183-2 also asks for licences, file names and the SHA-512 hash of each deliverable file. AMA does not have these data, so the file does not claim conformity with that guideline.
