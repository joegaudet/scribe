# frozen_string_literal: true

RSpec.describe Scribe::Schema do
  let(:schema) do
    { type: "object", properties: { title: { type: "string", minLength: 1, maxLength: 80 } }, required: ["title"] }
  end

  it "gives no problem for good arguments" do
    expect(described_class.problems(schema, { "title" => "A" })).to eq([])
  end

  it "points at a missing required field" do
    expect(described_class.problems(schema, {}).map { |p| p[:pointer] }).to eq(["/title"])
  end

  it "points at a field that is too long" do
    problems = described_class.problems(schema, { "title" => "x" * 81 })
    expect(problems.map { |p| p[:pointer] }).to eq(["/title"])
    expect(problems.first[:detail]).to be_a(String)
  end

  it "points at the root when the arguments are not an object" do
    expect(described_class.problems(schema, []).map { |p| p[:pointer] }).to eq([""])
  end
end
