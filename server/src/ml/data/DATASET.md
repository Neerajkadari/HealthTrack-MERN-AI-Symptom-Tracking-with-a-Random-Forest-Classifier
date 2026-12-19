# Training data

`Training.csv` and `Testing.csv` are the public Kaggle dataset
**"Disease Prediction Using Machine Learning"** by kaushil268:

https://www.kaggle.com/datasets/kaushil268/disease-prediction-using-machine-learning

- 4,920 training rows and 42 test rows
- 133 columns: 132 binary symptom features plus one `prognosis` label column
- 41 distinct condition labels (as measured from the data)
- Licence shown on the dataset page: Open Database (ODbL) / Database Contents

These files are the training data for the Random Forest in `ml/model.py`,
trained by `python -m ml.train_model`. Nothing else from any other project is
used.
