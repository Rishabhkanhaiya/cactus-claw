import pptx
from pptx import Presentation

def create_summary_pptx(output_path):
    prs = Presentation()

    # Slide 1: Title Slide
    slide_layout = prs.slide_layouts[0]
    slide = prs.slides.add_slide(slide_layout)
    title = slide.shapes.title
    subtitle = slide.placeholders[1]
    title.text = "Northstar Hardware Co. Audit Summary"
    subtitle.text = "Executive Operational Review"

    # Slide 2: Performance Overview (Growth Trends)
    # Data extracted: Q1 (1200, 92.5%), Q2 (1275, 93.3%), Q3 (1350, 94.1%), Q4 (1425, 94.9%)
    # Q1 (1500, 95.7%), Q2 (1575, 92.5%), Q3 (1650, 93.3%), Q4 (1725, 94.1%)
    # Q1 (1800, 94.9%), Q2 (1875, 95.7%), Q3 (1950, 92.5%), Q4 (2025, 93.3%)
    slide_layout = prs.slide_layouts[1]
    slide = prs.slides.add_slide(slide_layout)
    title = slide.shapes.title
    title.text = "Volume & On-Time Performance Trends"
    bullets = slide.placeholders[1].text_frame
    
    bullets.text = "Shipment volume trended up from 1200 to 2025."
    bullets.add_paragraph().text = "On-time rates fluctuated between 92.5% and 95.7%."
    bullets.add_paragraph().text = "Steady increase in operational scale observed."
    bullets.add_paragraph().text = "Peak shipments reached 2025 in final Q4."

    # Slide 3: Primary Operational Delays
    slide_layout = prs.slide_layouts[1]
    slide = prs.slides.add_slide(slide_layout)
    title = slide.shapes.title
    title.text = "Key Operational Challenges"
    bullets = slide.placeholders[1].text_frame
    
    bullets.text = "Customs paperwork reconciliation delays."
    bullets.add_paragraph().text = "Manual invoice matching issues identified."
    bullets.add_paragraph().text = "Recurring friction in documentation workflows."
    bullets.add_paragraph().text = "Processes impacting on-time delivery rates."

    # Slide 4: Recommended Remediation
    slide_layout = prs.slide_layouts[1]
    slide = prs.slides.add_slide(slide_layout)
    title = slide.shapes.title
    title.text = "Proposed Remediation Strategy"
    bullets = slide.placeholders[1].text_frame
    
    bullets.text = "Implement automated schema validation."
    bullets.add_paragraph().text = "Flag exceptions above $500 variance."
    bullets.add_paragraph().text = "Introduce weekly regional scorecards."
    bullets.add_paragraph().text = "Reduce manual intervention requirements."

    # Slide 5: Summary Conclusion
    slide_layout = prs.slide_layouts[1]
    slide = prs.slides.add_slide(slide_layout)
    title = slide.shapes.title
    title.text = "Executive Conclusion"
    bullets = slide.placeholders[1].text_frame
    
    bullets.text = "Significant growth in order volume (1200 to 2025)."
    bullets.add_paragraph().text = "Consistency in delay patterns across periods."
    bullets.add_paragraph().text = "Automation is critical for scale management."
    bullets.add_paragraph().text = "Targeted validation will mitigate variance risks."

    prs.save(output_path)
    print(f"Successfully saved to {output_path}")

if __name__ == "__main__":
    create_summary_pptx("exec_summary.pptx")
