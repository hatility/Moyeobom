// QR 사진을 맥의 Vision 으로 읽어 글자를 찍어요 (맥에서만 · extras 점검이 써요): swift scripts/ui/qr-decode.swift <png>...
import Foundation
import Vision
import AppKit
for path in CommandLine.arguments.dropFirst() {
  guard let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("ERR open \(path)"); continue }
  let req = VNDetectBarcodesRequest()
  req.symbologies = [.qr]
  try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
  let v = (req.results ?? []).compactMap { $0.payloadStringValue }.first ?? "NONE"
  print(v)
}
